import { Router } from 'express';
import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config/index.js';
import { getDatabasePool, query } from '../database/index.js';
import { authenticateJwt } from '../middleware/auth.middleware.js';
import { requireAdmin } from '../middleware/rbac.middleware.js';
import {
  brandingSchema,
  canonicalOrigin,
  concurrencyMetadataSchema,
  findConflictingSiteByOrigin,
  isReservedPrimaryOrigin,
} from '../middleware/white-label.middleware.js';
import { FetchTelegramTransport, sanitizeTelegramError } from '../notifications/telegramTransport.js';
import { loadTelegramHubConfigFromEnv } from '../notifications/topicRouter.js';
import { escapeTelegramHtml } from '../notifications/messageRenderer.js';
import { buildSiteChangeEntries, maskTelegramValue } from '../utils/siteActivityLog.js';
import { querySiteAnalyticsReport } from '../controllers/analytics.controller.js';
import { aboutPageConfigSchema } from '../utils/aboutConfig.js';
import {
  UI_VERSION_REGISTRY,
  computeUiVersionUpdate,
  parseAndResolveUiShareCode,
  resolveSiteUiVersion,
  validateRequestedUiVersion,
} from '../utils/uiVersionRegistry.js';

const router = Router();
const ACTIVATION_OTP_TTL_HOURS = 24;
const RESET_OTP_TTL_MINUTES = 15;

const siteBaseShape = {
  brand_key: z.string().trim().min(1).max(120),
  origin: z.string().max(500).refine(value => canonicalOrigin(value) !== null).nullable(),
  name: z.string().trim().min(1).max(120),
  enabled: z.boolean().optional(),
  status: z.enum(['draft', 'active', 'disabled']).optional(),
  branding: brandingSchema,
};

function validateSiteLifecycle(site: { status?: string; enabled?: boolean; origin: string | null }) {
  return (site.status !== undefined || site.enabled !== undefined)
    && (site.status !== 'active' || site.origin !== null)
    && (site.enabled !== true || site.origin !== null)
    && (site.status === undefined || site.enabled === undefined || site.enabled === (site.status === 'active'));
}

export const siteSchema = z.object({
  ...siteBaseShape,
  ui_version: z.string().trim().min(1).max(49).optional(),
}).strict().refine(validateSiteLifecycle);

export const siteUpdateSchema = z.object({
  ...siteBaseShape,
  ...concurrencyMetadataSchema.shape,
}).strict().refine(validateSiteLifecycle);

const inviteSchema = z.object({
  email: z.string().trim().email().max(200),
  purpose: z.enum(['activation', 'password_reset']).optional(),
}).strict();

function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function generateInvitePin(): string {
  return String(randomInt(100000, 1000000));
}

function hashOtp(siteId: string, email: string, purpose: 'activation' | 'password_reset', otp: string): string {
  return createHmac('sha256', config.jwt.secret)
    .update(`${siteId}:${email.toLowerCase()}:${purpose}:${otp}`)
    .digest('hex');
}

function isPrimarySiteRow(row: { brand_key?: string | null; branding?: any }): boolean {
  return row.brand_key === 'vtauto' || row.branding?.isPrimaryVtAuto === true;
}

async function logSiteActivity(
  siteId: string,
  actorUserId: string | undefined,
  actorEmail: string | undefined,
  action: string,
  details: Record<string, unknown> = {},
) {
  await query(
    `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [siteId, actorUserId || null, actorEmail || null, action, JSON.stringify(details)],
  );
}

const uiVersionUpdateSchema = z
  .object({
    uiVersion: z.string().trim().min(1).max(49).optional(),
    uiCode: z.string().trim().min(2).max(80).optional(),
    autoUpdateUi: z.boolean().optional(),
    rollback: z.boolean().optional(),
  })
  .strict();

const uiCloneResolveSchema = z
  .object({
    uiCode: z.string().trim().min(2).max(80),
    targetSiteId: z.string().trim().min(1).max(40).optional(),
  })
  .strict();

router.use(authenticateJwt, requireAdmin);

router.get('/ui-registry', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ ok: true, data: UI_VERSION_REGISTRY });
});

router.post('/ui-clone/resolve', async (req, res, next) => {
  const parsed = uiCloneResolveSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_ui_code',
      message: 'Mã giao diện không hợp lệ.',
    });
  }
  try {
    let targetSiteCode = 'partner';
    let targetIsPrimary = false;
    const targetSiteId = parsed.data.targetSiteId;
    if (targetSiteId === 'vtauto') {
      targetSiteCode = 'vtauto';
      targetIsPrimary = true;
    } else if (targetSiteId && /^[1-9]\d{0,17}$/.test(targetSiteId)) {
      const targetRes = await query<{ brand_key: string; branding: Record<string, unknown> }>(
        'SELECT brand_key, branding FROM white_label_sites WHERE id = $1 LIMIT 1',
        [targetSiteId],
      );
      if (!targetRes.rows.length) {
        return res.status(404).json({ ok: false, error: 'not_found', message: 'Không tìm thấy website đích.' });
      }
      targetIsPrimary = isPrimarySiteRow(targetRes.rows[0]);
      targetSiteCode = targetIsPrimary ? 'vtauto' : targetRes.rows[0].brand_key;
    }

    const resolved = parseAndResolveUiShareCode(parsed.data.uiCode, targetSiteCode, targetIsPrimary);
    if (!resolved.ok) {
      return res.status(400).json({
        ok: false,
        error: resolved.error,
        message: resolved.message,
      });
    }

    let sourceSiteName = resolved.sourceSiteCode || 'Hệ thống';
    if (resolved.sourceSiteCode === 'vtauto') {
      const vtRes = await query<{ site_name?: string | null }>('SELECT site_name FROM website_settings WHERE id = 1 LIMIT 1');
      sourceSiteName = (vtRes.rows[0]?.site_name || '').trim() || 'VT AUTO';
    } else if (resolved.sourceSiteCode) {
      const srcRes = await query<{ name: string }>(
        'SELECT name FROM white_label_sites WHERE lower(brand_key) = $1 LIMIT 1',
        [resolved.sourceSiteCode],
      );
      if (srcRes.rows[0]?.name) {
        sourceSiteName = srcRes.rows[0].name;
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      data: {
        uiCode: resolved.normalizedCode,
        sourceSiteCode: resolved.sourceSiteCode,
        sourceSiteName,
        requestedVersionId: resolved.requestedVersionId,
        targetVersion: {
          id: resolved.targetVersion.id,
          name: resolved.targetVersion.name,
          family: resolved.targetVersion.family,
          description: resolved.targetVersion.description,
          immutable: Boolean(resolved.targetVersion.immutable),
          revision: resolved.targetVersion.revision || null,
          sourceVersionId: resolved.targetVersion.sourceVersionId || null,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/sites', async (_req, res, next) => {
  try {
    const result = await query('SELECT * FROM white_label_sites ORDER BY id');
    res.setHeader('Cache-Control', 'no-store');
    const rows = result.rows.map((row) => ({
      ...row,
      ui_version: resolveSiteUiVersion(
        row.ui_version,
        row.brand_key,
        isPrimarySiteRow(row),
        Boolean(row.auto_update_ui),
      ).id,
      auto_update_ui: Boolean(row.auto_update_ui),
    }));
    return res.json({ ok: true, data: rows });
  } catch (err) { return next(err); }
});

router.put('/sites/:id/ui-version', async (req, res, next) => {
  const parsed = uiVersionUpdateSchema.safeParse(req.body);
  if (!parsed.success || !/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_ui_version_payload',
      message: 'Yêu cầu cập nhật phiên bản giao diện không hợp lệ.',
    });
  }
  try {
    const prevRes = await query<{
      id: string;
      brand_key: string;
      branding: Record<string, unknown>;
      ui_version: string | null;
      previous_ui_version: string | null;
      auto_update_ui: boolean | null;
    }>(
      'SELECT id, brand_key, branding, ui_version, previous_ui_version, auto_update_ui FROM white_label_sites WHERE id = $1 LIMIT 1',
      [req.params.id],
    );
    if (!prevRes.rows.length) return res.status(404).json({ ok: false, error: 'not_found' });
    const prev = prevRes.rows[0];
    const isPrimary = isPrimarySiteRow(prev);
    const computed = computeUiVersionUpdate({
      currentVersion: prev.ui_version,
      previousVersion: prev.previous_ui_version,
      currentAutoUpdate: Boolean(prev.auto_update_ui),
      siteCode: prev.brand_key,
      isPrimaryVtAuto: isPrimary,
      input: parsed.data,
    });
    if (!computed.ok) {
      return res.status(400).json({
        ok: false,
        error: computed.error,
        message: computed.message,
      });
    }

    const updated = await query(
      `UPDATE white_label_sites
       SET ui_version = $1,
           previous_ui_version = $2,
           auto_update_ui = $3,
           updated_at = now()
       WHERE id = $4
       RETURNING *`,
      [computed.nextUiVersion, computed.nextPreviousUiVersion, computed.nextAutoUpdateUi, req.params.id],
    );

    await logSiteActivity(
      req.params.id,
      req.user?.id,
      req.user?.email,
      parsed.data.rollback
        ? 'ui_version_rollback'
        : parsed.data.uiCode
          ? 'ui_version_cloned'
          : 'ui_version_updated',
      {
        previousVersion: prev.ui_version,
        nextVersion: computed.nextUiVersion,
        autoUpdateUi: computed.nextAutoUpdateUi,
        ...(computed.clonedFromCode ? { uiCode: computed.clonedFromCode } : {}),
      },
    );

    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, data: updated.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/sites/:id/about', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({ ok: false, error: 'invalid_site_id', message: 'ID website không hợp lệ.' });
  }
  const parsed = aboutPageConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_about_config',
      message: 'Dữ liệu trang Giới thiệu không hợp lệ.',
      details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  try {
    const updated = await query(
      `UPDATE white_label_sites
       SET branding = jsonb_set(COALESCE(branding, '{}'::jsonb), '{aboutConfig}', $1::jsonb, true),
           updated_at = now()
       WHERE id = $2
       RETURNING *`,
      [JSON.stringify(parsed.data), req.params.id],
    );
    if (!updated.rows.length) {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'about_updated', {
      menuLabel: parsed.data.menuLabel,
      enabled: parsed.data.enabled,
    });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      data: {
        aboutConfig: parsed.data,
        site: updated.rows[0],
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/sites', async (req, res, next) => {
  const parsed = siteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_site',
      message: 'Dữ liệu tạo website không hợp lệ.',
    });
  }
  const rawKey = parsed.data.brand_key.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{1,58}$/.test(rawKey)) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_brand_key',
      message: 'Mã website chỉ gồm chữ thường a-z, số 0-9, dấu gạch dưới (_) hoặc gạch ngang (-), tối thiểu 2 ký tự.',
    });
  }
  if (rawKey === 'vtauto') {
    return res.status(409).json({
      ok: false,
      error: 'brand_key_exists',
      message: 'Mã website vtauto thuộc hệ thống VT AUTO chính.',
    });
  }

  const requestedUi = parsed.data.ui_version || 'v1';
  const validatedUi = validateRequestedUiVersion(requestedUi, rawKey, false);
  if (!validatedUi) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_ui_version',
      message: 'Giao diện khởi tạo không hợp lệ hoặc không tương thích với website đối tác.',
    });
  }

  const { origin, name, branding } = parsed.data;
  const status = parsed.data.status ?? (parsed.data.enabled ? 'active' : 'draft');
  const initialBranding = { siteName: name, ...(branding || {}) };
  try {
    if (origin) {
      if (isReservedPrimaryOrigin(origin)) {
        return res.status(409).json({ ok: false, error: 'origin_reserved', message: 'Không thể sử dụng tên miền chính của VT AUTO.' });
      }
      const conflict = await findConflictingSiteByOrigin(origin);
      if (conflict) {
        return res.status(409).json({ ok: false, error: 'origin_exists', message: `Tên miền này đã được gán cho website ${conflict.name}.` });
      }
    }
    const result = await query(
      'INSERT INTO white_label_sites (brand_key, origin, name, enabled, status, branding, ui_version, auto_update_ui) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,false) RETURNING *',
      [rawKey, origin, name, status === 'active', status, JSON.stringify(initialBranding), validatedUi.id],
    );
    await logSiteActivity(String(result.rows[0].id), req.user?.id, req.user?.email, 'site_created', {
      brand_key: rawKey,
      ui_version: validatedUi.id,
      auto_update_ui: false,
    });
    return res.status(201).json({ ok: true, data: result.rows[0] });
  } catch (err: any) {
    if (err.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: err.constraint === 'white_label_sites_brand_key_key' ? 'brand_key_exists' : 'origin_exists',
        message:
          err.constraint === 'white_label_sites_brand_key_key'
            ? 'Mã website này đã tồn tại. Vui lòng chọn mã khác.'
            : 'Tên miền này đã được sử dụng cho website khác.',
      });
    }
    return next(err);
  }
});

router.put('/sites/:id', async (req, res, next) => {
  const parsed = siteUpdateSchema.safeParse(req.body);
  if (!parsed.success || !/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_site',
      message: 'Dữ liệu website không hợp lệ.',
      details: parsed.success
        ? [{ path: 'id', message: 'Invalid site ID' }]
        : parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  const { brand_key, origin, name, branding, baseUpdatedAt, baseBranding, baseName, forceOverwrite } = parsed.data;
  const status = parsed.data.status ?? (parsed.data.enabled ? 'active' : 'disabled');
  try {
    if (origin) {
      if (isReservedPrimaryOrigin(origin)) {
        return res.status(409).json({ ok: false, error: 'origin_reserved', message: 'Không thể sử dụng tên miền chính của VT AUTO.' });
      }
      const conflict = await findConflictingSiteByOrigin(origin, req.params.id);
      if (conflict) {
        return res.status(409).json({ ok: false, error: 'origin_exists', message: `Tên miền này đã được gán cho website ${conflict.name}.` });
      }
    }
    const prevRes = await query<{ brand_key: string; origin: string | null; name: string; status: string; branding: Record<string, unknown>; updated_at: string }>(
      'SELECT brand_key, origin, name, status, branding, updated_at FROM white_label_sites WHERE id = $1 LIMIT 1',
      [req.params.id],
    );
    if (!prevRes.rows.length) return res.status(404).json({ ok: false, error: 'not_found' });
    const prev = prevRes.rows[0];

    let finalName = name;
    let finalBranding: Record<string, unknown> = branding as Record<string, unknown>;
    let autoMergedFields: string[] = [];

    if (baseUpdatedAt) {
      const allKeys = Array.from(new Set([...Object.keys(prev.branding || {}), ...Object.keys(branding || {}), ...Object.keys(baseBranding || {})]));
      const { mergeConcurrentBranding } = await import('../utils/brandingMerge.js');
      const mergeRes = mergeConcurrentBranding({
        currentName: prev.name,
        currentBranding: prev.branding || {},
        currentUpdatedAt: prev.updated_at,
        incomingName: name,
        incomingBranding: finalBranding,
        baseUpdatedAt,
        baseBranding,
        baseName,
        allowedKeys: allKeys,
        forceOverwrite,
      });
      if (!mergeRes.ok) {
        return res.status(409).json({
          ok: false,
          error: 'branding_conflict',
          message: 'Website vừa được đối tác hoặc quản trị viên khác cập nhật ở cùng mục dữ liệu.',
          conflicts: mergeRes.conflicts,
          serverSite: prev,
        });
      }
      finalName = mergeRes.mergedName;
      finalBranding = mergeRes.mergedBranding;
      autoMergedFields = mergeRes.autoMergedFields;
    }

    const result = await query(
      'UPDATE white_label_sites SET brand_key=$1, origin=$2, name=$3, enabled=$4, status=$5, branding=$6::jsonb, updated_at=now() WHERE id=$7 RETURNING *',
      [brand_key, origin, finalName, status === 'active', status, JSON.stringify(finalBranding), req.params.id],
    );
    if (!result.rows.length) return res.status(404).json({ ok: false, error: 'not_found' });

    const brandingFields = Array.from(new Set([...Object.keys(prev.branding || {}), ...Object.keys(finalBranding || {})]));
    const changes = buildSiteChangeEntries(
      { brand_key: prev.brand_key, origin: prev.origin, name: prev.name, status: prev.status, ...(prev.branding || {}) },
      { brand_key, origin, name: finalName, status, ...(finalBranding || {}) },
      ['brand_key', 'origin', 'name', 'status', ...brandingFields],
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'site_updated', { changes, autoMergedFields });

    return res.json({ ok: true, data: result.rows[0], autoMergedFields });
  } catch (err: any) {
    if (err.code === '23505') return res.status(409).json({ ok: false, error: err.constraint === 'white_label_sites_brand_key_key' ? 'brand_key_exists' : 'origin_exists' });
    return next(err);
  }
});

router.get('/sites/:id/history', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ ok: false, error: 'invalid_site' });
  try {
    const result = await query(
      `SELECT id, actor_user_id, actor_email, action, details, created_at
       FROM public.white_label_activity_logs
       WHERE site_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.params.id],
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/sites/:id/managers', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ ok: false, error: 'invalid_site' });
  try {
    const siteCheck = await query('SELECT id FROM public.white_label_sites WHERE id = $1', [req.params.id]);
    if (!siteCheck.rows.length) return res.status(404).json({ ok: false, error: 'not_found' });

    // Auto-mark expired pending invitations on read
    await query(
      `UPDATE public.white_label_invitations
       SET status = 'expired'
       WHERE site_id = $1 AND status = 'pending' AND expires_at <= now()`,
      [req.params.id],
    );

    const [invitations, members, activityLogs] = await Promise.all([
      query(
        `SELECT id, site_id, email, COALESCE(purpose, 'activation') AS purpose, status, expires_at, accepted_at, revoked_at, created_at
         FROM public.white_label_invitations
         WHERE site_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [req.params.id],
      ),
      query(
        `SELECT m.id, m.site_id, m.user_id, m.role, m.status, m.accepted_at, m.revoked_at, m.created_at,
                u.name AS user_name, u.email AS user_email, u.role AS user_role
         FROM public.white_label_site_members m
         JOIN public.users u ON u.id = m.user_id
         WHERE m.site_id = $1
         ORDER BY m.created_at DESC`,
        [req.params.id],
      ),
      query(
        `SELECT id, site_id, actor_email, action, details, created_at
         FROM public.white_label_activity_logs
         WHERE site_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [req.params.id],
      ),
    ]);

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      data: {
        invitations: invitations.rows,
        members: members.rows,
        activityLogs: activityLogs.rows,
      },
    });
  } catch (err) { return next(err); }
});

router.post('/sites/:id/invitations', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ ok: false, error: 'invalid_site' });
  const parsed = inviteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_email' });

  const email = parsed.data.email.toLowerCase();
  const purpose: 'activation' | 'password_reset' = parsed.data.purpose || 'activation';
  try {
    const siteCheck = await query<{ id: string; name: string; brand_key: string; branding: any }>(
      'SELECT id, name, brand_key, branding FROM public.white_label_sites WHERE id = $1',
      [req.params.id],
    );
    if (!siteCheck.rows.length) return res.status(404).json({ ok: false, error: 'not_found' });
    if (isPrimarySiteRow(siteCheck.rows[0])) {
      return res.status(403).json({
        ok: false,
        error: 'primary_site_forbidden',
        message: 'Không mở đăng ký hoặc cấp OTP Partner cho Web chính VT AUTO.',
      });
    }

    const existingUserRes = await query<{ id: string; role: string; disabled: boolean }>(
      'SELECT id, role, disabled FROM public.users WHERE lower(email) = $1 LIMIT 1',
      [email],
    );
    const existingUser = existingUserRes.rows[0] || null;
    if (existingUser?.disabled) {
      return res.status(409).json({
        ok: false,
        error: 'account_disabled',
        message: 'Tài khoản này đang bị vô hiệu hóa.',
      });
    }

    if (purpose === 'password_reset') {
      if (!existingUser) {
        return res.status(404).json({
          ok: false,
          error: 'user_not_found',
          message: 'Email này chưa có tài khoản hoạt động trên hệ thống.',
        });
      }
      const memberRes = await query(
        `SELECT id FROM public.white_label_site_members
         WHERE site_id = $1 AND user_id = $2 AND revoked_at IS NULL
         LIMIT 1`,
        [req.params.id, existingUser.id],
      );
      if (!memberRes.rows.length) {
        return res.status(403).json({
          ok: false,
          error: 'not_site_member',
          message: 'Tài khoản này không có quyền quản lý website này.',
        });
      }
    }

    // Revoke any previous pending OTPs for the same site + email + purpose
    await query(
      `UPDATE public.white_label_invitations
       SET status = 'revoked', revoked_at = now()
       WHERE site_id = $1 AND lower(email) = $2 AND COALESCE(purpose, 'activation') = $3 AND status = 'pending'`,
      [req.params.id, email, purpose],
    );

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const otp = generateInvitePin();
    const pinHash = hashOtp(req.params.id, email, purpose, otp);
    const ttlMs = purpose === 'password_reset' ? RESET_OTP_TTL_MINUTES * 60 * 1000 : ACTIVATION_OTP_TTL_HOURS * 3600 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();

    const inserted = await query(
      `INSERT INTO public.white_label_invitations (site_id, email, purpose, token_hash, pin_hash, pin_attempts, status, expires_at, invited_by_user_id)
       VALUES ($1, $2, $3, $4, $5, 0, 'pending', $6, $7)
       RETURNING id, site_id, email, COALESCE(purpose, 'activation') AS purpose, status, expires_at, created_at`,
      [req.params.id, email, purpose, tokenHash, pinHash, expiresAt, req.user?.id || null],
    );

    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, purpose === 'password_reset' ? 'reset_otp_created' : 'activation_otp_created', {
      email,
      purpose,
      targetRole: existingUser?.role || 'partner',
      existingAccount: Boolean(existingUser),
    });

    res.setHeader('Cache-Control', 'no-store');
    return res.status(201).json({
      ok: true,
      data: {
        invitation: inserted.rows[0],
        otp,
        invitePin: otp,
        purpose,
        expiresAt,
      },
    });
  } catch (err) { return next(err); }
});

router.post('/sites/:id/invitations/:invitationId/resend', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.invitationId)) {
    return res.status(400).json({ ok: false, error: 'invalid_request', message: 'Yêu cầu không hợp lệ.' });
  }
  try {
    const existing = await query<{ id: string; email: string; purpose: string; status: string; site_name: string }>(
      `SELECT i.id, i.email, COALESCE(i.purpose, 'activation') AS purpose, i.status, s.name AS site_name
       FROM public.white_label_invitations i
       JOIN public.white_label_sites s ON s.id = i.site_id
       WHERE i.id = $1 AND i.site_id = $2
       LIMIT 1`,
      [req.params.invitationId, req.params.id],
    );
    if (!existing.rows.length) {
      return res.status(404).json({ ok: false, error: 'invitation_not_found', message: 'Không tìm thấy mã OTP này.' });
    }
    if (existing.rows[0].status === 'accepted') {
      return res.status(409).json({ ok: false, error: 'invitation_already_accepted', message: 'Mã OTP này đã được sử dụng.' });
    }

    const email = existing.rows[0].email.toLowerCase();
    const purpose: 'activation' | 'password_reset' = existing.rows[0].purpose === 'password_reset' ? 'password_reset' : 'activation';
    await query(
      `UPDATE public.white_label_invitations
       SET status = 'revoked', revoked_at = now()
       WHERE site_id = $1 AND lower(email) = $2 AND COALESCE(purpose, 'activation') = $3 AND status = 'pending'`,
      [req.params.id, email, purpose],
    );

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const otp = generateInvitePin();
    const pinHash = hashOtp(req.params.id, email, purpose, otp);
    const ttlMs = purpose === 'password_reset' ? RESET_OTP_TTL_MINUTES * 60 * 1000 : ACTIVATION_OTP_TTL_HOURS * 3600 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();

    const inserted = await query(
      `INSERT INTO public.white_label_invitations (site_id, email, purpose, token_hash, pin_hash, pin_attempts, status, expires_at, invited_by_user_id)
       VALUES ($1, $2, $3, $4, $5, 0, 'pending', $6, $7)
       RETURNING id, site_id, email, COALESCE(purpose, 'activation') AS purpose, status, expires_at, created_at`,
      [req.params.id, email, purpose, tokenHash, pinHash, expiresAt, req.user?.id || null],
    );

    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'otp_regenerated', { email, purpose });

    res.setHeader('Cache-Control', 'no-store');
    return res.status(201).json({
      ok: true,
      data: {
        invitation: inserted.rows[0],
        otp,
        invitePin: otp,
        purpose,
        expiresAt,
      },
    });
  } catch (err) { return next(err); }
});

router.post('/sites/:id/invitations/:invitationId/revoke', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.invitationId)) {
    return res.status(400).json({ ok: false, error: 'invalid_request', message: 'Yêu cầu không hợp lệ.' });
  }
  try {
    const existing = await query<{ id: string; email: string; status: string }>(
      `SELECT id, email, status FROM public.white_label_invitations WHERE id = $1 AND site_id = $2 LIMIT 1`,
      [req.params.invitationId, req.params.id],
    );
    if (!existing.rows.length) {
      return res.status(404).json({ ok: false, error: 'invitation_not_found', message: 'Không tìm thấy lời mời này. Danh sách sẽ được làm mới.' });
    }
    const current = existing.rows[0];
    if (current.status === 'accepted') {
      return res.status(409).json({ ok: false, error: 'invitation_already_accepted', message: 'Lời mời này đã được đối tác chấp nhận nên không thể thu hồi.' });
    }
    if (current.status === 'revoked') {
      return res.json({ ok: true, data: { id: current.id, email: current.email, status: 'revoked' } });
    }
    const updated = await query<{ id: string; email: string }>(
      `UPDATE public.white_label_invitations
       SET status = 'revoked', revoked_at = now()
       WHERE id = $1 AND site_id = $2
       RETURNING id, email`,
      [req.params.invitationId, req.params.id],
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'invitation_revoked', {
      email: updated.rows[0].email,
    });
    return res.json({ ok: true, data: { ...updated.rows[0], status: 'revoked' } });
  } catch (err) { return next(err); }
});

router.post('/sites/:id/invitations/:invitationId/archive', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.invitationId)) {
    return res.status(400).json({ ok: false, error: 'invalid_request', message: 'Yêu cầu không hợp lệ.' });
  }
  try {
    const existing = await query<{ id: string; email: string; status: string; expires_at: string }>(
      `SELECT id, email, status, expires_at FROM public.white_label_invitations WHERE id = $1 AND site_id = $2 LIMIT 1`,
      [req.params.invitationId, req.params.id],
    );
    if (!existing.rows.length) {
      return res.status(404).json({ ok: false, error: 'invitation_not_found', message: 'Không tìm thấy lời mời này.' });
    }
    const current = existing.rows[0];
    const isExpired = current.status === 'pending' && new Date(current.expires_at).getTime() <= Date.now();
    if (!['expired', 'revoked'].includes(current.status) && !isExpired) {
      return res.status(409).json({
        ok: false,
        error: 'invitation_not_archivable',
        message: 'Chỉ có thể lưu trữ lời mời đã hết hạn hoặc đã thu hồi.',
      });
    }
    await query(
      `DELETE FROM public.white_label_invitations WHERE id = $1 AND site_id = $2`,
      [req.params.invitationId, req.params.id],
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'invitation_archived', {
      email: current.email,
      previousStatus: isExpired ? 'expired' : current.status,
    });
    return res.json({ ok: true, data: { id: current.id, archived: true } });
  } catch (err) { return next(err); }
});

router.post('/sites/:id/members/:memberId/revoke', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.memberId)) {
    return res.status(400).json({ ok: false, error: 'invalid_request', message: 'Yêu cầu không hợp lệ.' });
  }
  try {
    const updated = await query<{ id: string; user_id: string }>(
      `UPDATE public.white_label_site_members
       SET status = 'revoked', revoked_at = now(), updated_at = now()
       WHERE id = $1 AND site_id = $2 AND status = 'active'
       RETURNING id, user_id`,
      [req.params.memberId, req.params.id],
    );
    if (!updated.rows.length) {
      return res.status(404).json({ ok: false, error: 'member_not_found', message: 'Không tìm thấy quyền truy cập đang hoạt động.' });
    }

    const userId = updated.rows[0].user_id;
    const otherActive = await query(
      `SELECT 1 FROM public.white_label_site_members WHERE user_id = $1 AND status = 'active' LIMIT 1`,
      [userId],
    );
    if (!otherActive.rows.length) {
      await query(
        `UPDATE public.users SET disabled = true WHERE id = $1 AND role = 'partner'`,
        [userId],
      );
    }

    const userRow = await query<{ email: string }>('SELECT email FROM public.users WHERE id = $1 LIMIT 1', [userId]);
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'access_revoked', {
      email: userRow.rows[0]?.email || '',
    });

    return res.json({ ok: true, data: { id: updated.rows[0].id, status: 'revoked' } });
  } catch (err) { return next(err); }
});

router.post('/sites/:id/members/:memberId/restore', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.memberId)) {
    return res.status(400).json({ ok: false, error: 'invalid_request', message: 'Yêu cầu không hợp lệ.' });
  }
  try {
    const updated = await query<{ id: string; user_id: string }>(
      `UPDATE public.white_label_site_members
       SET status = 'active', revoked_at = NULL, updated_at = now()
       WHERE id = $1 AND site_id = $2 AND status = 'revoked'
       RETURNING id, user_id`,
      [req.params.memberId, req.params.id],
    );
    if (!updated.rows.length) {
      return res.status(404).json({ ok: false, error: 'member_not_found', message: 'Không tìm thấy quyền truy cập đã thu hồi để khôi phục.' });
    }

    const userId = updated.rows[0].user_id;
    await query(
      `UPDATE public.users SET disabled = false, status = 'approved' WHERE id = $1 AND role = 'partner'`,
      [userId],
    );

    const userRow = await query<{ email: string }>('SELECT email FROM public.users WHERE id = $1 LIMIT 1', [userId]);
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'access_restored', {
      email: userRow.rows[0]?.email || '',
    });

    return res.json({ ok: true, data: { id: updated.rows[0].id, status: 'active' } });
  } catch (err) { return next(err); }
});

router.delete('/sites/:id/members/:memberId', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.memberId)) {
    return res.status(400).json({ ok: false, error: 'invalid_request', message: 'Yêu cầu không hợp lệ.' });
  }
  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    const memberRes = await client.query<{ id: string; user_id: string; status: string; email: string }>(
      `SELECT m.id, m.user_id, m.status, u.email
       FROM public.white_label_site_members m
       JOIN public.users u ON u.id = m.user_id
       WHERE m.id = $1 AND m.site_id = $2
       FOR UPDATE OF m`,
      [req.params.memberId, req.params.id],
    );
    if (!memberRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ ok: false, error: 'member_not_found', message: 'Không tìm thấy đối tác này trên website.' });
    }
    const member = memberRes.rows[0];
    if (member.status !== 'revoked') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        ok: false,
        error: 'member_not_revoked',
        message: 'Chỉ có thể xóa đối tác đã bị thu hồi quyền truy cập.',
      });
    }

    await client.query(
      `DELETE FROM public.white_label_site_members WHERE id = $1 AND site_id = $2`,
      [member.id, req.params.id],
    );

    if (member.email) {
      await client.query(
        `UPDATE public.white_label_invitations
         SET status = 'revoked', revoked_at = now()
         WHERE site_id = $1 AND lower(email) = $2 AND status = 'pending'`,
        [req.params.id, member.email.toLowerCase()],
      );
    }

    const otherActive = await client.query(
      `SELECT 1 FROM public.white_label_site_members WHERE user_id = $1 AND status = 'active' LIMIT 1`,
      [member.user_id],
    );
    if (!otherActive.rows.length) {
      await client.query(
        `UPDATE public.users SET disabled = true WHERE id = $1 AND role = 'partner'`,
        [member.user_id],
      );
    }

    await client.query(
      `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
       VALUES ($1, $2, $3, 'partner_deleted', $4::jsonb)`,
      [
        req.params.id,
        req.user?.id || null,
        req.user?.email || null,
        JSON.stringify({ email: member.email || '', memberId: member.id }),
      ],
    );

    await client.query('COMMIT');
    return res.json({ ok: true, data: { id: member.id, deleted: true, email: member.email } });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* ignore */ }
    return next(err);
  } finally {
    client.release();
  }
});

const telegramConfigSchema = z.object({
  telegram_chat_id: z.string().trim().regex(/^-?[1-9]\d{4,18}$/).nullable(),
  telegram_topic_id: z.number().int().min(2).max(2147483647).nullable().optional().default(null),
  telegram_enabled: z.boolean(),
  telegram_copy_primary: z.boolean().optional().default(false),
}).strict();

const telegramTestSchema = z.object({
  telegram_chat_id: z.string().trim().regex(/^-?[1-9]\d{4,18}$/).nullable().optional(),
  telegram_topic_id: z.number().int().min(2).max(2147483647).nullable().optional(),
}).strict();

router.put('/sites/:id/telegram', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({ ok: false, error: 'invalid_site', message: 'Mã website không hợp lệ.' });
  }
  const parsed = telegramConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_telegram_config',
      message: 'Telegram Chat ID hoặc Topic ID không đúng định dạng (vd: -1001234567890 hoặc ID số).',
    });
  }

  const { telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_copy_primary } = parsed.data;
  const nextTopicId = telegram_chat_id ? (telegram_topic_id ?? null) : null;

  try {
    const existingRes = await query<{
      id: string;
      telegram_chat_id: string | null;
      telegram_topic_id: number | null;
      telegram_enabled: boolean;
      telegram_copy_primary: boolean;
      telegram_confirmed_at: string | null;
      telegram_last_status: string | null;
      telegram_last_error: string | null;
    }>(
      `SELECT id, telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_copy_primary, telegram_confirmed_at, telegram_last_status, telegram_last_error
       FROM public.white_label_sites
       WHERE id = $1
       LIMIT 1`,
      [req.params.id],
    );
    if (!existingRes.rows.length) {
      return res.status(404).json({ ok: false, error: 'not_found', message: 'Không tìm thấy website.' });
    }

    const current = existingRes.rows[0];
    const destinationChanged =
      (current.telegram_chat_id || null) !== telegram_chat_id ||
      (current.telegram_topic_id ?? null) !== nextTopicId;

    const nextConfirmedAt = !telegram_chat_id || destinationChanged ? null : current.telegram_confirmed_at;
    const nextLastStatus = !telegram_chat_id
      ? null
      : destinationChanged
        ? 'untested'
        : current.telegram_last_status;
    const nextLastError = !telegram_chat_id || destinationChanged ? null : current.telegram_last_error;

    if (telegram_enabled && (!telegram_chat_id || !nextConfirmedAt)) {
      return res.status(400).json({
        ok: false,
        error: 'telegram_destination_unconfirmed',
        message: 'Vui lòng gửi thông báo thử thành công trước khi bật thông báo khách hàng cho website này.',
      });
    }

    const updatedRes = await query(
      `UPDATE public.white_label_sites
       SET telegram_chat_id = $1,
           telegram_topic_id = $2,
           telegram_enabled = $3,
           telegram_copy_primary = $4,
           telegram_confirmed_at = $5,
           telegram_last_status = $6,
           telegram_last_error = $7,
           updated_at = now()
       WHERE id = $8
       RETURNING *`,
      [
        telegram_chat_id,
        nextTopicId,
        telegram_enabled,
        telegram_copy_primary,
        nextConfirmedAt,
        nextLastStatus,
        nextLastError,
        req.params.id,
      ],
    );

    const changes = buildSiteChangeEntries(
      {
        telegram_chat_id: current.telegram_chat_id,
        telegram_topic_id: current.telegram_topic_id,
        telegram_enabled: current.telegram_enabled,
        telegram_copy_primary: current.telegram_copy_primary,
      },
      {
        telegram_chat_id,
        telegram_topic_id: nextTopicId,
        telegram_enabled,
        telegram_copy_primary,
      },
      ['telegram_chat_id', 'telegram_topic_id', 'telegram_enabled', 'telegram_copy_primary'],
      { sensitiveFields: new Set(['telegram_chat_id', 'telegram_topic_id']) },
    );

    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'telegram_config_updated', {
      changes,
    });

    return res.json({ ok: true, data: updatedRes.rows[0] });
  } catch (err) { return next(err); }
});

router.post('/sites/:id/telegram/test', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({ ok: false, error: 'invalid_site', message: 'Mã website không hợp lệ.' });
  }
  const parsed = telegramTestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_telegram_config',
      message: 'Telegram Chat ID hoặc Topic ID không đúng định dạng.',
    });
  }

  try {
    const siteRes = await query<{
      id: string;
      name: string;
      telegram_chat_id: string | null;
      telegram_topic_id: number | null;
    }>(
      `SELECT id, name, telegram_chat_id, telegram_topic_id
       FROM public.white_label_sites
       WHERE id = $1
       LIMIT 1`,
      [req.params.id],
    );
    if (!siteRes.rows.length) {
      return res.status(404).json({ ok: false, error: 'not_found', message: 'Không tìm thấy website.' });
    }

    const site = siteRes.rows[0];
    const targetChatId =
      parsed.data.telegram_chat_id !== undefined ? parsed.data.telegram_chat_id : site.telegram_chat_id;
    const targetTopicId =
      parsed.data.telegram_topic_id !== undefined ? parsed.data.telegram_topic_id : site.telegram_topic_id;

    if (!targetChatId || !/^-?[1-9]\d{4,18}$/.test(targetChatId)) {
      return res.status(400).json({
        ok: false,
        error: 'telegram_chat_id_missing',
        message: 'Vui lòng nhập Telegram Chat ID hợp lệ trước khi gửi thử.',
      });
    }

    const hubConfig = loadTelegramHubConfigFromEnv();
    if (!hubConfig.botToken) {
      return res.status(503).json({
        ok: false,
        error: 'bot_token_missing',
        message: 'Hệ thống chưa cấu hình TELEGRAM_HUB_BOT_TOKEN.',
      });
    }

    const transport = new FetchTelegramTransport();
    const testResult = await transport.sendMessage({
      botToken: hubConfig.botToken,
      chatId: Number(targetChatId),
      messageThreadId: targetTopicId ?? undefined,
      text: [
        '🧪 <b>KIỂM TRA KẾT NỐI TELEGRAM</b>',
        `• <b>Website:</b> ${escapeTelegramHtml(site.name)}`,
        '• <b>Trạng thái:</b> Kết nối thành công',
        '• <i>Thông báo kiểm tra không chứa dữ liệu khách hàng.</i>',
      ].join('\n'),
      parseMode: 'HTML',
      disableNotification: false,
    });

    if (testResult.outcome === 'sent') {
      const updatedRes = await query(
        `UPDATE public.white_label_sites
         SET telegram_chat_id = $1,
             telegram_topic_id = $2,
             telegram_confirmed_at = now(),
             telegram_last_status = 'confirmed',
             telegram_last_error = NULL,
             telegram_last_tested_at = now(),
             updated_at = now()
         WHERE id = $3
         RETURNING *`,
        [targetChatId, targetTopicId ?? null, req.params.id],
      );
      await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'telegram_test_succeeded', {
        chatId: maskTelegramValue(targetChatId),
        topicId: maskTelegramValue(targetTopicId ?? null),
      });
      return res.json({ ok: true, data: { confirmed: true, site: updatedRes.rows[0] } });
    }

    const cleanErr = sanitizeTelegramError(testResult.errorCode, hubConfig.botToken);
    const failedRes = await query(
      `UPDATE public.white_label_sites
       SET telegram_chat_id = $1,
           telegram_topic_id = $2,
           telegram_confirmed_at = NULL,
           telegram_enabled = false,
           telegram_last_status = 'failed',
           telegram_last_error = $3,
           telegram_last_tested_at = now(),
           updated_at = now()
       WHERE id = $4
       RETURNING *`,
      [targetChatId, targetTopicId ?? null, cleanErr, req.params.id],
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, 'telegram_test_failed', {
      errorCode: cleanErr,
      chatId: maskTelegramValue(targetChatId),
      topicId: maskTelegramValue(targetTopicId ?? null),
    });

    return res.status(400).json({
      ok: false,
      error: 'telegram_test_failed',
      message: `Không thể gửi thông báo thử tới Telegram (${cleanErr}). Vui lòng kiểm tra Chat ID và đảm bảo bot đã được thêm vào nhóm/cuộc trò chuyện.`,
      data: { confirmed: false, errorCode: cleanErr, site: failedRes.rows[0] },
    });
  } catch (err) { return next(err); }
});

router.post('/sites/:id/verify-domain', async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({ ok: false, error: 'invalid_site', message: 'Mã website không hợp lệ.' });
  }
  const rawOrigin = typeof req.body?.origin === 'string' ? req.body.origin.trim() : '';
  const origin = canonicalOrigin(rawOrigin);
  if (!origin) {
    return res.status(400).json({ ok: false, error: 'invalid_origin', message: 'Tên miền không hợp lệ (ví dụ: https://tauto.fun).' });
  }
  if (isReservedPrimaryOrigin(origin)) {
    return res.status(409).json({ ok: false, error: 'origin_reserved', message: 'Không thể sử dụng tên miền chính của VT AUTO.' });
  }
  try {
    const conflict = await findConflictingSiteByOrigin(origin, req.params.id);
    if (conflict) {
      return res.status(409).json({ ok: false, error: 'origin_exists', message: `Tên miền này đã được gán cho website ${conflict.name}.` });
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    try {
      const probe = await fetch(origin, { method: 'HEAD', redirect: 'follow', signal: ac.signal });
      const ok = probe.status >= 200 && probe.status < 400;
      return res.json({
        ok: true,
        data: {
          reachable: ok,
          statusCode: probe.status,
          finalUrl: probe.url || origin,
        },
      });
    } catch {
      return res.json({
        ok: true,
        data: {
          reachable: false,
          statusCode: null,
          finalUrl: origin,
        },
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return next(err);
  }
});

// Admin website analytics (supports siteKey = all | vtauto | <siteId>)
router.get('/analytics', async (req, res, next) => {
  try {
    const rawKey = typeof req.query.siteKey === 'string' ? req.query.siteKey.trim() : 'all';
    let siteKeys: string[] | null = null;
    if (rawKey && rawKey !== 'all') {
      if (rawKey === 'vtauto') {
        siteKeys = ['vtauto'];
      } else if (/^[1-9]\d{0,17}$/.test(rawKey)) {
        siteKeys = [rawKey];
      } else {
        return res.status(400).json({ ok: false, error: 'invalid_site', message: 'Mã website không hợp lệ.' });
      }
    }

    const report = await querySiteAnalyticsReport({
      siteKeys,
      preset: typeof req.query.preset === 'string' ? req.query.preset : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      tz: typeof req.query.tz === 'string' ? req.query.tz : 'Asia/Seoul',
      includeComparison: rawKey === 'all',
    });
    return res.json({ ok: true, data: report });
  } catch (err) {
    return next(err);
  }
});

export default router;
