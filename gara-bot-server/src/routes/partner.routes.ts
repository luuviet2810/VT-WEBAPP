import { Buffer } from 'node:buffer';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config/index.js';
import { query, getDatabasePool } from '../database/index.js';
import { authenticateJwt } from '../middleware/auth.middleware.js';
import {
  brandingSchema,
  canonicalOrigin,
  concurrencyMetadataSchema,
  findConflictingSiteByOrigin,
  findEnabledSite,
  isReservedPrimaryOrigin,
  originCandidates,
} from '../middleware/white-label.middleware.js';
import { detectBrandingImage } from './branding-assets.routes.js';
import { generatePresignedDownloadUrl, generatePresignedUploadUrl, isR2Configured } from '../storage/r2.service.js';
import { FetchTelegramTransport, sanitizeTelegramError } from '../notifications/telegramTransport.js';
import { loadTelegramHubConfigFromEnv } from '../notifications/topicRouter.js';
import { escapeTelegramHtml } from '../notifications/messageRenderer.js';
import { buildSiteChangeEntries, maskTelegramValue } from '../utils/siteActivityLog.js';
import { mergeConcurrentBranding } from '../utils/brandingMerge.js';
import { querySiteAnalyticsReport } from '../controllers/analytics.controller.js';
import { aboutPageConfigSchema } from '../utils/aboutConfig.js';

const router = Router();

const ALLOWED_PARTNER_BRANDING_KEYS = [
  'siteName',
  'slogan',
  'logoUrl',
  'logoHeight',
  'faviconUrl',
  'primaryColor',
  'themePreset',
  'themeSecondaryColor',
  'themeAccentColor',
  'themeSoftSurface',
  'themePageBackground',
  'themeFooterBackground',
  'themeTextColor',
  'themeGradient',
  'bgDesktopUrl',
  'bgMobileUrl',
  'bgHeaderUrl',
  'bgFooterUrl',
  'bgOpacity',
  'bgSize',
  'bgPosition',
  'bgOverlayColor',
  'bgOverlayOpacity',
  'bgBlur',
  'bgAttachment',
  'bgHeaderOpacity',
  'bgFooterOpacity',
  'designConfig',
  'socialTitle',
  'socialDescription',
  'socialImageUrl',
  'phoneDisplay',
  'phoneRaw',
  'address1',
  'address2',
  'facebookUrl',
  'messengerUrl',
  'zaloUrl',
  'kakaoUrl',
  'tiktokUrl',
  'tiktokDisplay',
  'bannerEnabled',
  'bannerImages',
  'aboutConfig',
] as const;

const MAX_BRANDING_BYTES = 2 * 1024 * 1024;
const R2_TIMEOUT_MS = 15_000;
const types: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const mimeToExt: Record<string, 'png' | 'jpg' | 'webp'> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const partnerPresignedSchema = z
  .object({
    fileName: z.string().trim().min(1).max(255),
    fileSize: z.number().int().positive().max(MAX_BRANDING_BYTES),
    mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  })
  .strict();

const partnerConfirmSchema = z
  .object({
    key: z.string().min(10).max(200),
  })
  .strict();

const PARTNER_SITE_COLUMNS = `id, brand_key, origin, name, status, branding, ui_version, previous_ui_version, auto_update_ui, updated_at, telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_confirmed_at, telegram_last_status, telegram_last_error, telegram_last_tested_at`;
const PARTNER_SITE_COLUMNS_ALIASED = `s.id, s.brand_key, s.origin, s.name, s.status, s.branding, s.ui_version, s.previous_ui_version, s.auto_update_ui, s.updated_at, s.telegram_chat_id, s.telegram_topic_id, s.telegram_enabled, s.telegram_confirmed_at, s.telegram_last_status, s.telegram_last_error, s.telegram_last_tested_at`;

const partnerBrandingUpdateSchema = z
  .object({
    siteName: z.string().trim().min(1).max(120),
    origin: z.string().max(500).nullable().optional(),
    branding: brandingSchema,
    ...concurrencyMetadataSchema.shape,
  })
  .strict();

const partnerTelegramConfigSchema = z
  .object({
    telegram_chat_id: z.string().trim().regex(/^-?[1-9]\d{4,18}$/).nullable(),
    telegram_topic_id: z.number().int().min(2).max(2147483647).nullable().optional().default(null),
    telegram_enabled: z.boolean(),
  })
  .strict();

const partnerTelegramTestSchema = z
  .object({
    telegram_chat_id: z.string().trim().regex(/^-?[1-9]\d{4,18}$/).nullable().optional(),
    telegram_topic_id: z.number().int().min(2).max(2147483647).nullable().optional(),
  })
  .strict();

const acceptInviteSchema = z
  .object({
    token: z.string().trim().min(32).max(200),
    email: z.string().trim().email().max(200),
    name: z.string().trim().max(100).optional().default(''),
    password: z.string().min(6).max(128),
    pin: z.string().trim().regex(/^\d{6}$/).optional(),
  })
  .strict();

function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function hashInvitePin(pin: string, tokenHash: string): string {
  return createHash('sha256').update(`${pin}:${tokenHash}`).digest('hex');
}

function verifyInvitePin(pin: string, tokenHash: string, expectedPinHash: string): boolean {
  const actual = Buffer.from(hashInvitePin(pin, tokenHash), 'hex');
  const expected = Buffer.from(expectedPinHash, 'hex');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function previewSecret(): string | null {
  const secret = config.jwt.secret;
  return secret ? createHmac('sha256', secret).update('white-label-preview-v1').digest('hex') : null;
}

async function logActivity(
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

export function createRequirePartnerSiteAccess(dbQuery: typeof query = query) {
  return async function requirePartnerSiteAccess(req: Request, res: Response, next: NextFunction) {
    if (!req.user) {
      return res.status(401).json({ ok: false, error: 'unauthorized' });
    }
    const siteId = req.params.siteId;
    if (!/^[1-9]\d{0,17}$/.test(siteId)) {
      return res.status(400).json({ ok: false, error: 'invalid_site' });
    }
    if (req.user.role === 'admin') {
      return next();
    }
    if (req.user.role !== 'partner' && req.user.role !== 'staff') {
      return res.status(403).json({ ok: false, error: 'partner_role_required' });
    }
    try {
      const member = await dbQuery<{ id: string }>(
        `SELECT id FROM public.white_label_site_members
         WHERE site_id = $1 AND user_id = $2 AND status = 'active'
         LIMIT 1`,
        [siteId, req.user.id],
      );
      if (!member.rows.length) {
        return res.status(403).json({ ok: false, error: 'site_access_denied' });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export const requirePartnerSiteAccess = createRequirePartnerSiteAccess();

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Verify one-time invitation token (read-only)
router.get('/invitations/verify', async (req, res, next) => {
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (!token || token.length < 32) {
    return res.status(400).json({ ok: false, error: 'invalid_invitation' });
  }
  try {
    const result = await query<{
      id: string;
      site_id: string;
      email: string;
      status: string;
      expires_at: string;
      pin_hash: string | null;
      site_name: string;
    }>(
      `SELECT i.id, i.site_id, i.email, i.status, i.expires_at, i.pin_hash, s.name AS site_name
       FROM public.white_label_invitations i
       JOIN public.white_label_sites s ON s.id = i.site_id
       WHERE i.token_hash = $1
       LIMIT 1`,
      [hashToken(token)],
    );
    const inv = result.rows[0];
    if (!inv) return res.status(404).json({ ok: false, error: 'invitation_not_found' });
    if (inv.status !== 'pending') {
      return res.status(410).json({ ok: false, error: `invitation_${inv.status}` });
    }
    if (new Date(inv.expires_at).getTime() <= Date.now()) {
      return res.status(410).json({ ok: false, error: 'invitation_expired' });
    }
    const existingUser = await query<{ id: string; role: string }>(
      'SELECT id, role FROM public.users WHERE lower(email) = lower($1) LIMIT 1',
      [inv.email],
    );
    return res.json({
      ok: true,
      data: {
        email: inv.email,
        siteName: inv.site_name,
        expiresAt: inv.expires_at,
        accountExists: existingUser.rows.length > 0,
        accountRole: existingUser.rows[0]?.role || null,
        requiresPin: Boolean(inv.pin_hash),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// Accept one-time manually shared invitation link with matching email + password (atomic transaction)
router.post('/invitations/accept', async (req, res, next) => {
  const parsed = acceptInviteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_accept_payload' });
  }
  const { token, email, name, password, pin } = parsed.data;
  const normalizedEmail = email.toLowerCase();
  const tokenHash = hashToken(token);
  const client = await getDatabasePool().connect();

  try {
    await client.query('BEGIN');

    const lockedInv = await client.query<{
      id: string;
      site_id: string;
      email: string;
      pin_hash: string | null;
      pin_attempts: number;
    }>(
      `SELECT id, site_id, email, pin_hash, COALESCE(pin_attempts, 0) AS pin_attempts
       FROM public.white_label_invitations
       WHERE token_hash = $1
         AND lower(email) = $2
         AND status = 'pending'
         AND expires_at > now()
       FOR UPDATE`,
      [tokenHash, normalizedEmail],
    );

    if (!lockedInv.rows.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        ok: false,
        error: 'invitation_invalid_or_expired',
        message: 'Liên kết mời không hợp lệ, đã hết hạn, đã sử dụng hoặc email không khớp.',
      });
    }

    const invitation = lockedInv.rows[0];
    if (invitation.pin_hash) {
      if (!pin) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          ok: false,
          error: 'pin_required',
          message: 'Vui lòng nhập mã PIN 6 chữ số được cấp riêng cho lời mời này.',
        });
      }
      if (!verifyInvitePin(pin, tokenHash, invitation.pin_hash)) {
        const nextAttempts = Number(invitation.pin_attempts || 0) + 1;
        if (nextAttempts >= 5) {
          await client.query(
            `UPDATE public.white_label_invitations
             SET pin_attempts = $1, status = 'revoked', revoked_at = now()
             WHERE id = $2`,
            [nextAttempts, invitation.id],
          );
          await client.query('COMMIT');
          return res.status(401).json({
            ok: false,
            error: 'invalid_invite_pin',
            message: 'Mã PIN không đúng. Liên kết mời đã bị vô hiệu hóa do nhập sai quá 5 lần.',
          });
        }
        await client.query(
          `UPDATE public.white_label_invitations SET pin_attempts = $1 WHERE id = $2`,
          [nextAttempts, invitation.id],
        );
        await client.query('COMMIT');
        return res.status(401).json({
          ok: false,
          error: 'invalid_invite_pin',
          message: `Mã PIN không đúng. Còn ${5 - nextAttempts} lần thử.`,
        });
      }
    }

    const existingUser = await client.query<{
      id: string;
      role: string;
      name: string;
      status: string;
      disabled: boolean;
      password_hash: string;
    }>(
      'SELECT id, role, name, status, disabled, password_hash FROM public.users WHERE lower(email) = $1 FOR UPDATE',
      [normalizedEmail],
    );

    let userId: string;
    let displayName: string;
    let userRole: string;
    let userStatus: string;

    if (existingUser.rows.length > 0) {
      const existing = existingUser.rows[0];
      if (existing.disabled) {
        await client.query('ROLLBACK');
        return res.status(403).json({
          ok: false,
          error: 'account_disabled',
          message: 'Tài khoản này đang bị vô hiệu hóa. Vui lòng liên hệ Quản trị viên.',
        });
      }
      // Never overwrite an existing account's role or password; verify their current password instead.
      const passwordOk = await bcrypt.compare(password, existing.password_hash);
      if (!passwordOk) {
        await client.query('ROLLBACK');
        return res.status(401).json({
          ok: false,
          error: 'existing_account_password_mismatch',
          message: 'Tài khoản đã tồn tại. Vui lòng nhập đúng mật khẩu hiện tại để kích hoạt quyền quản lý website.',
        });
      }
      userId = existing.id;
      displayName = existing.name;
      userRole = existing.role;
      userStatus = existing.role === 'partner' ? 'approved' : existing.status;
      if (existing.role === 'partner') {
        await client.query(
          `UPDATE public.users SET status = 'approved', disabled = false WHERE id = $1`,
          [userId],
        );
      }
    } else {
      if (password.length < 8) {
        await client.query('ROLLBACK');
        return res.status(400).json({ ok: false, error: 'password_too_short', message: 'Mật khẩu phải có ít nhất 8 ký tự.' });
      }
      if (!name.trim()) {
        await client.query('ROLLBACK');
        return res.status(400).json({ ok: false, error: 'name_required', message: 'Vui lòng nhập tên hiển thị.' });
      }
      const passwordHash = await bcrypt.hash(password, 10);
      displayName = name.trim();
      userRole = 'partner';
      userStatus = 'approved';
      const created = await client.query<{ id: string }>(
        `INSERT INTO public.users (id, name, email, password_hash, role, status, disabled)
         VALUES ($1, $2, $3, $4, 'partner', 'approved', false)
         RETURNING id`,
        [randomUUID(), displayName, normalizedEmail, passwordHash],
      );
      userId = created.rows[0].id;
    }

    await client.query(
      `UPDATE public.white_label_invitations
       SET status = 'accepted', accepted_at = now(), accepted_by_user_id = $1
       WHERE id = $2`,
      [userId, invitation.id],
    );

    await client.query(
      `INSERT INTO public.white_label_site_members (site_id, user_id, role, status, accepted_at, revoked_at)
       VALUES ($1, $2, 'partner_manager', 'active', now(), NULL)
       ON CONFLICT (site_id, user_id)
       DO UPDATE SET status = 'active', accepted_at = now(), revoked_at = NULL, updated_at = now()`,
      [invitation.site_id, userId],
    );

    await client.query(
      `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
       VALUES ($1, $2, $3, 'invitation_accepted', $4::jsonb)`,
      [
        invitation.site_id,
        userId,
        normalizedEmail,
        JSON.stringify({
          name: displayName,
          userRole,
          existingAccount: existingUser.rows.length > 0,
        }),
      ],
    );

    await client.query('COMMIT');

    const jwtToken = jwt.sign(
      { id: userId, email: normalizedEmail, name: displayName, role: userRole },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn as jwt.SignOptions['expiresIn'] },
    );

    return res.json({
      ok: true,
      data: {
        token: jwtToken,
        user: { id: userId, name: displayName, email: normalizedEmail, role: userRole, status: userStatus },
      },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
});

// Simple per-IP+email rate limiter for Partner OTP auth endpoints (10 attempts / 15 min)
const partnerAuthAttempts = new Map<string, { count: number; resetAt: number }>();
function checkPartnerAuthRateLimit(req: Request, email: string): boolean {
  const now = Date.now();
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || 'unknown';
  const key = `${ip}:${email.toLowerCase()}`;
  const entry = partnerAuthAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    partnerAuthAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= 10;
}

function hashOtp(siteId: string, email: string, purpose: 'activation' | 'password_reset', otp: string): string {
  return createHmac('sha256', config.jwt.secret)
    .update(`${siteId}:${email.toLowerCase()}:${purpose}:${otp}`)
    .digest('hex');
}

function verifyOtpHash(siteId: string, email: string, purpose: 'activation' | 'password_reset', otp: string, storedHash: string): boolean {
  const expected = hashOtp(siteId, email, purpose, otp);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

async function resolvePartnerSiteFromRequest(req: Request) {
  const rawOrigin =
    (typeof req.body?.origin === 'string' && req.body.origin) ||
    req.get('origin') ||
    req.get('referer') ||
    '';
  const candidates = originCandidates(rawOrigin);
  if (!candidates.length) return null;
  for (const c of candidates) {
    if (isReservedPrimaryOrigin(c)) return null;
  }
  let site = null;
  for (const c of candidates) {
    site = await findEnabledSite(c);
    if (site) break;
  }
  if (!site) return null;
  if (site.brand_key === 'vtauto' || (site.branding as any)?.isPrimaryVtAuto === true) {
    return null;
  }
  return site;
}

const partnerRegisterSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  otp: z.string().trim().regex(/^\d{6}$/),
  password: z.string().min(1).max(200),
  origin: z.string().max(500).optional(),
}).strict();

router.post('/auth/register', async (req, res, next) => {
  const parsed = partnerRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_request',
      message: 'Vui lòng nhập đầy đủ Họ tên, Email, mã OTP 6 chữ số và Mật khẩu.',
    });
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  if (!checkPartnerAuthRateLimit(req, normalizedEmail)) {
    return res.status(429).json({
      ok: false,
      error: 'rate_limited',
      message: 'Thao tác quá nhiều lần. Vui lòng thử lại sau 15 phút.',
    });
  }

  const site = await resolvePartnerSiteFromRequest(req);
  if (!site) {
    return res.status(403).json({
      ok: false,
      error: 'invalid_site_origin',
      message: 'Tên miền này không hỗ trợ đăng ký tài khoản đối tác.',
    });
  }

  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');

    const lockedOtp = await client.query<{
      id: string;
      pin_hash: string | null;
      pin_attempts: number;
    }>(
      `SELECT id, pin_hash, COALESCE(pin_attempts, 0) AS pin_attempts
       FROM public.white_label_invitations
       WHERE site_id = $1
         AND lower(email) = $2
         AND COALESCE(purpose, 'activation') = 'activation'
         AND status = 'pending'
         AND expires_at > now()
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [site.id, normalizedEmail],
    );

    if (!lockedOtp.rows.length || !lockedOtp.rows[0].pin_hash) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        ok: false,
        error: 'otp_invalid_or_expired',
        message: 'Email chưa được cấp quyền hoặc mã OTP kích hoạt không hợp lệ / đã hết hạn.',
      });
    }

    const otpRow = lockedOtp.rows[0];
    if (!verifyOtpHash(String(site.id), normalizedEmail, 'activation', parsed.data.otp, otpRow.pin_hash!)) {
      const nextAttempts = Number(otpRow.pin_attempts || 0) + 1;
      if (nextAttempts >= 5) {
        await client.query(
          `UPDATE public.white_label_invitations SET pin_attempts = $1, status = 'revoked', revoked_at = now() WHERE id = $2`,
          [nextAttempts, otpRow.id],
        );
        await client.query('COMMIT');
        return res.status(401).json({
          ok: false,
          error: 'invalid_otp',
          message: 'Mã OTP không đúng. Mã OTP đã bị vô hiệu hóa do nhập sai quá 5 lần.',
        });
      }
      await client.query(`UPDATE public.white_label_invitations SET pin_attempts = $1 WHERE id = $2`, [nextAttempts, otpRow.id]);
      await client.query('COMMIT');
      return res.status(401).json({
        ok: false,
        error: 'invalid_otp',
        message: `Mã OTP không đúng. Còn ${5 - nextAttempts} lần thử.`,
      });
    }

    const existingUser = await client.query<{
      id: string;
      role: string;
      name: string;
      status: string;
      disabled: boolean;
      password_hash: string;
    }>(
      'SELECT id, role, name, status, disabled, password_hash FROM public.users WHERE lower(email) = $1 FOR UPDATE',
      [normalizedEmail],
    );

    let userId: string;
    let displayName: string;
    let userRole: string;
    let userStatus: string;

    if (existingUser.rows.length > 0) {
      const existing = existingUser.rows[0];
      if (existing.disabled) {
        await client.query('ROLLBACK');
        return res.status(403).json({ ok: false, error: 'account_disabled', message: 'Tài khoản này đang bị vô hiệu hóa.' });
      }
      const passwordOk = await bcrypt.compare(parsed.data.password, existing.password_hash);
      if (!passwordOk) {
        await client.query('ROLLBACK');
        return res.status(401).json({
          ok: false,
          error: 'existing_account_password_mismatch',
          message: 'Tài khoản đã tồn tại. Vui lòng nhập đúng mật khẩu hiện tại để kích hoạt quyền quản lý website này.',
        });
      }
      userId = existing.id;
      displayName = existing.name;
      userRole = existing.role;
      userStatus = existing.role === 'partner' ? 'approved' : existing.status;
      if (existing.role === 'partner') {
        await client.query(`UPDATE public.users SET status = 'approved', disabled = false WHERE id = $1`, [userId]);
      }
    } else {
      if (parsed.data.password.length < 8) {
        await client.query('ROLLBACK');
        return res.status(400).json({ ok: false, error: 'password_too_short', message: 'Mật khẩu phải có ít nhất 8 ký tự.' });
      }
      const passwordHash = await bcrypt.hash(parsed.data.password, 10);
      displayName = parsed.data.name.trim();
      userRole = 'partner';
      userStatus = 'approved';
      const created = await client.query<{ id: string }>(
        `INSERT INTO public.users (id, name, email, password_hash, role, status, disabled)
         VALUES ($1, $2, $3, $4, 'partner', 'approved', false)
         RETURNING id`,
        [randomUUID(), displayName, normalizedEmail, passwordHash],
      );
      userId = created.rows[0].id;
    }

    await client.query(
      `UPDATE public.white_label_invitations SET status = 'accepted', accepted_at = now(), accepted_by_user_id = $1 WHERE id = $2`,
      [userId, otpRow.id],
    );

    await client.query(
      `INSERT INTO public.white_label_site_members (site_id, user_id, role, status, accepted_at, revoked_at)
       VALUES ($1, $2, 'partner_manager', 'active', now(), NULL)
       ON CONFLICT (site_id, user_id)
       DO UPDATE SET status = 'active', accepted_at = now(), revoked_at = NULL, updated_at = now()`,
      [site.id, userId],
    );

    await client.query(
      `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
       VALUES ($1, $2, $3, 'partner_otp_activated', $4::jsonb)`,
      [site.id, userId, normalizedEmail, JSON.stringify({ name: displayName, userRole, existingAccount: existingUser.rows.length > 0 })],
    );

    await client.query('COMMIT');

    const jwtToken = jwt.sign(
      { id: userId, email: normalizedEmail, name: displayName, role: userRole },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn as jwt.SignOptions['expiresIn'] },
    );

    return res.json({
      ok: true,
      data: {
        token: jwtToken,
        user: { id: userId, name: displayName, email: normalizedEmail, role: userRole, status: userStatus },
      },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
});

const partnerResetPasswordSchema = z.object({
  email: z.string().trim().email().max(200),
  otp: z.string().trim().regex(/^\d{6}$/),
  newPassword: z.string().min(8).max(200),
  origin: z.string().max(500).optional(),
}).strict();

router.post('/auth/reset-password', async (req, res, next) => {
  const parsed = partnerResetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_request',
      message: 'Vui lòng nhập Email, mã OTP 6 chữ số và mật khẩu mới tối thiểu 8 ký tự.',
    });
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  if (!checkPartnerAuthRateLimit(req, normalizedEmail)) {
    return res.status(429).json({
      ok: false,
      error: 'rate_limited',
      message: 'Thao tác quá nhiều lần. Vui lòng thử lại sau 15 phút.',
    });
  }

  const site = await resolvePartnerSiteFromRequest(req);
  if (!site) {
    return res.status(403).json({
      ok: false,
      error: 'invalid_site_origin',
      message: 'Tên miền này không hỗ trợ đặt lại mật khẩu đối tác.',
    });
  }

  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');

    const lockedOtp = await client.query<{
      id: string;
      pin_hash: string | null;
      pin_attempts: number;
    }>(
      `SELECT id, pin_hash, COALESCE(pin_attempts, 0) AS pin_attempts
       FROM public.white_label_invitations
       WHERE site_id = $1
         AND lower(email) = $2
         AND COALESCE(purpose, 'activation') = 'password_reset'
         AND status = 'pending'
         AND expires_at > now()
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [site.id, normalizedEmail],
    );

    if (!lockedOtp.rows.length || !lockedOtp.rows[0].pin_hash) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        ok: false,
        error: 'otp_invalid_or_expired',
        message: 'Mã OTP đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
      });
    }

    const otpRow = lockedOtp.rows[0];
    if (!verifyOtpHash(String(site.id), normalizedEmail, 'password_reset', parsed.data.otp, otpRow.pin_hash!)) {
      const nextAttempts = Number(otpRow.pin_attempts || 0) + 1;
      if (nextAttempts >= 5) {
        await client.query(
          `UPDATE public.white_label_invitations SET pin_attempts = $1, status = 'revoked', revoked_at = now() WHERE id = $2`,
          [nextAttempts, otpRow.id],
        );
        await client.query('COMMIT');
        return res.status(401).json({
          ok: false,
          error: 'invalid_otp',
          message: 'Mã OTP không đúng. Mã OTP đã bị vô hiệu hóa do nhập sai quá 5 lần.',
        });
      }
      await client.query(`UPDATE public.white_label_invitations SET pin_attempts = $1 WHERE id = $2`, [nextAttempts, otpRow.id]);
      await client.query('COMMIT');
      return res.status(401).json({
        ok: false,
        error: 'invalid_otp',
        message: `Mã OTP không đúng. Còn ${5 - nextAttempts} lần thử.`,
      });
    }

    const userRes = await client.query<{ id: string; disabled: boolean }>(
      `SELECT u.id, u.disabled
       FROM public.users u
       JOIN public.white_label_site_members m ON m.user_id = u.id
       WHERE lower(u.email) = $1
         AND m.site_id = $2
         AND m.revoked_at IS NULL
       LIMIT 1
       FOR UPDATE OF u`,
      [normalizedEmail, site.id],
    );

    if (!userRes.rows.length || userRes.rows[0].disabled) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        ok: false,
        error: 'account_not_eligible',
        message: 'Tài khoản không hợp lệ hoặc đã bị thu hồi quyền quản lý website này.',
      });
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await client.query(
      `UPDATE public.users SET password_hash = $1, password_changed_at = now() WHERE id = $2`,
      [newHash, userRes.rows[0].id],
    );

    await client.query(
      `UPDATE public.white_label_invitations SET status = 'accepted', accepted_at = now(), accepted_by_user_id = $1 WHERE id = $2`,
      [userRes.rows[0].id, otpRow.id],
    );

    await client.query(
      `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
       VALUES ($1, $2, $3, 'partner_password_reset', '{}'::jsonb)`,
      [site.id, userRes.rows[0].id, normalizedEmail],
    );

    await client.query('COMMIT');

    return res.json({
      ok: true,
      data: { message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.' },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
});

// List sites accessible to this user: all sites for verified admin, or active memberships for partner/staff
router.get('/sites', authenticateJwt, async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }
  const rawOrigin = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';
  const requestedOrigin = rawOrigin ? canonicalOrigin(rawOrigin) : null;
  try {
    const isSuperAdmin = req.user.role === 'admin';
    const result = isSuperAdmin
      ? await query<{ origin: string | null } & Record<string, unknown>>(
          `SELECT ${PARTNER_SITE_COLUMNS}
           FROM public.white_label_sites
           ORDER BY id`,
        )
      : await query<{ origin: string | null } & Record<string, unknown>>(
          `SELECT ${PARTNER_SITE_COLUMNS_ALIASED}
           FROM public.white_label_sites s
           JOIN public.white_label_site_members m ON m.site_id = s.id
           WHERE m.user_id = $1 AND m.status = 'active'
           ORDER BY s.id`,
          [req.user.id],
        );
    let rows = result.rows;
    if (requestedOrigin) {
      const reqUrl = new URL(requestedOrigin);
      const reqHost = reqUrl.hostname.replace(/^www\./, '');
      rows = rows.filter((row) => {
        if (!row.origin) return false;
        try {
          const siteHost = new URL(row.origin).hostname.replace(/^www\./, '');
          return siteHost === reqHost;
        } catch {
          return false;
        }
      });
    }
    return res.json({ ok: true, data: rows });
  } catch (err) {
    return next(err);
  }
});

// Activity & design revision history for partner's assigned site
router.get('/sites/:siteId/history', authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, actor_user_id, actor_email, action, details, created_at
       FROM public.white_label_activity_logs
       WHERE site_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.params.siteId],
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Update ONLY allowed branding/contact/SEO/domain fields on the partner's assigned site
router.put('/sites/:siteId/branding', authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  const parsed = partnerBrandingUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_branding',
      message: 'Dữ liệu thương hiệu không hợp lệ.',
      details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  try {
    const currentRes = await query<{ id: string; name: string; origin: string | null; status: string; branding: Record<string, unknown>; updated_at: string }>(
      'SELECT id, name, origin, status, branding, updated_at FROM public.white_label_sites WHERE id = $1 LIMIT 1',
      [req.params.siteId],
    );
    if (!currentRes.rows.length) return res.status(404).json({ ok: false, error: 'not_found' });

    const current = currentRes.rows[0];
    let nextOrigin = current.origin;
    if (parsed.data.origin !== undefined) {
      if (parsed.data.origin === null || parsed.data.origin.trim() === '') {
        if (current.status === 'active') {
          return res.status(400).json({
            ok: false,
            error: 'origin_required_for_active_site',
            message: 'Website đang hoạt động công khai cần có tên miền hợp lệ.',
          });
        }
        nextOrigin = null;
      } else {
        const normalizedOrigin = canonicalOrigin(parsed.data.origin);
        if (!normalizedOrigin) {
          return res.status(400).json({
            ok: false,
            error: 'invalid_origin',
            message: 'Tên miền không hợp lệ. Vui lòng nhập dạng https://ten-mien.com.',
          });
        }
        if (isReservedPrimaryOrigin(normalizedOrigin)) {
          return res.status(409).json({
            ok: false,
            error: 'origin_reserved',
            message: 'Không thể sử dụng tên miền chính của VT AUTO.',
          });
        }
        const conflict = await findConflictingSiteByOrigin(normalizedOrigin, req.params.siteId);
        if (conflict) {
          return res.status(409).json({
            ok: false,
            error: 'origin_exists',
            message: 'Tên miền này đã được sử dụng cho một website khác.',
          });
        }
        nextOrigin = normalizedOrigin;
      }
    }

    const existingBranding = current.branding || {};
    const mergeResult = mergeConcurrentBranding({
      currentName: current.name,
      currentBranding: existingBranding,
      currentUpdatedAt: current.updated_at,
      incomingName: parsed.data.siteName,
      incomingBranding: parsed.data.branding as Record<string, unknown>,
      baseUpdatedAt: parsed.data.baseUpdatedAt,
      baseBranding: parsed.data.baseBranding,
      baseName: parsed.data.baseName,
      allowedKeys: ALLOWED_PARTNER_BRANDING_KEYS,
      forceOverwrite: parsed.data.forceOverwrite,
    });

    if (!mergeResult.ok) {
      return res.status(409).json({
        ok: false,
        error: 'branding_conflict',
        message: 'Website vừa được quản trị viên khác cập nhật ở cùng mục dữ liệu. Vui lòng tải lại bản mới nhất hoặc chọn ghi đè.',
        conflicts: mergeResult.conflicts,
        serverSite: current,
      });
    }

    const mergedBranding = mergeResult.mergedBranding;
    mergedBranding.siteName = mergeResult.mergedName;
    mergedBranding.tagline = '';

    const updated = await query(
      `UPDATE public.white_label_sites
       SET name = $1, origin = $2, branding = $3::jsonb, updated_at = now()
       WHERE id = $4
       RETURNING ${PARTNER_SITE_COLUMNS}`,
      [mergeResult.mergedName, nextOrigin, JSON.stringify(mergedBranding), req.params.siteId],
    );

    const changes = buildSiteChangeEntries(
      { name: current.name, origin: current.origin, ...existingBranding },
      { name: mergeResult.mergedName, origin: nextOrigin, ...mergedBranding },
      ['name', 'origin', ...ALLOWED_PARTNER_BRANDING_KEYS],
    );

    await logActivity(req.params.siteId, req.user?.id, req.user?.email, 'branding_updated', {
      siteName: mergeResult.mergedName,
      changes,
      autoMergedFields: mergeResult.autoMergedFields,
    });

    return res.json({
      ok: true,
      data: updated.rows[0],
      autoMergedFields: mergeResult.autoMergedFields,
    });
  } catch (err: any) {
    if (err?.code === '23505') {
      return res.status(409).json({
        ok: false,
        error: 'origin_exists',
        message: 'Tên miền này đã được sử dụng cho một website khác.',
      });
    }
    return next(err);
  }
});

// Update About page configuration independently for the partner's assigned site
router.put('/sites/:siteId/about', authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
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
      `UPDATE public.white_label_sites
       SET branding = jsonb_set(COALESCE(branding, '{}'::jsonb), '{aboutConfig}', $1::jsonb, true),
           updated_at = now()
       WHERE id = $2
       RETURNING ${PARTNER_SITE_COLUMNS}`,
      [JSON.stringify(parsed.data), req.params.siteId],
    );
    if (!updated.rows.length) {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    await logActivity(req.params.siteId, req.user?.id, req.user?.email, 'about_updated', {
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

// Update Telegram destination & enabled flag for partner's assigned site (never touches telegram_copy_primary)
router.put('/sites/:siteId/telegram', authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  const parsed = partnerTelegramConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'invalid_telegram_config',
      message: 'Telegram Chat ID hoặc Topic ID không đúng định dạng (vd: -1001234567890 hoặc ID số).',
    });
  }

  const { telegram_chat_id, telegram_topic_id, telegram_enabled } = parsed.data;
  const nextTopicId = telegram_chat_id ? (telegram_topic_id ?? null) : null;

  try {
    const existingRes = await query<{
      id: string;
      telegram_chat_id: string | null;
      telegram_topic_id: number | null;
      telegram_enabled: boolean;
      telegram_confirmed_at: string | null;
      telegram_last_status: string | null;
      telegram_last_error: string | null;
    }>(
      `SELECT id, telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_confirmed_at, telegram_last_status, telegram_last_error
       FROM public.white_label_sites
       WHERE id = $1
       LIMIT 1`,
      [req.params.siteId],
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
           telegram_confirmed_at = $4,
           telegram_last_status = $5,
           telegram_last_error = $6,
           updated_at = now()
       WHERE id = $7
       RETURNING ${PARTNER_SITE_COLUMNS}`,
      [
        telegram_chat_id,
        nextTopicId,
        telegram_enabled,
        nextConfirmedAt,
        nextLastStatus,
        nextLastError,
        req.params.siteId,
      ],
    );

    const changes = buildSiteChangeEntries(
      {
        telegram_chat_id: current.telegram_chat_id,
        telegram_topic_id: current.telegram_topic_id,
        telegram_enabled: current.telegram_enabled,
      },
      {
        telegram_chat_id,
        telegram_topic_id: nextTopicId,
        telegram_enabled,
      },
      ['telegram_chat_id', 'telegram_topic_id', 'telegram_enabled'],
      { sensitiveFields: new Set(['telegram_chat_id', 'telegram_topic_id']) },
    );

    await logActivity(req.params.siteId, req.user?.id, req.user?.email, 'telegram_config_updated', {
      changes,
    });

    return res.json({ ok: true, data: updatedRes.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.post('/sites/:siteId/telegram/test', authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  const parsed = partnerTelegramTestSchema.safeParse(req.body ?? {});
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
      [req.params.siteId],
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

    const maskedChat = maskTelegramValue(targetChatId);
    const maskedTopic = maskTelegramValue(targetTopicId ?? null);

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
         RETURNING ${PARTNER_SITE_COLUMNS}`,
        [targetChatId, targetTopicId ?? null, req.params.siteId],
      );
      await logActivity(req.params.siteId, req.user?.id, req.user?.email, 'telegram_test_succeeded', {
        chatId: maskedChat,
        topicId: maskedTopic,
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
       RETURNING ${PARTNER_SITE_COLUMNS}`,
      [targetChatId, targetTopicId ?? null, cleanErr, req.params.siteId],
    );
    await logActivity(req.params.siteId, req.user?.id, req.user?.email, 'telegram_test_failed', {
      errorCode: cleanErr,
      chatId: maskedChat,
      topicId: maskedTopic,
    });

    return res.status(400).json({
      ok: false,
      error: 'telegram_test_failed',
      message: `Không thể gửi thông báo thử tới Telegram (${cleanErr}). Vui lòng kiểm tra Chat ID và đảm bảo bot đã được thêm vào nhóm/cuộc trò chuyện.`,
      data: { confirmed: false, errorCode: cleanErr, site: failedRes.rows[0] },
    });
  } catch (err) {
    return next(err);
  }
});

// 1. Site-scoped presigned PUT URL for partner branding asset upload
router.post('/sites/:siteId/assets/presigned-upload', authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  if (!isR2Configured()) {
    return res.status(503).json({ ok: false, error: 'storage_not_configured', message: 'Máy chủ lưu trữ ảnh chưa được cấu hình.' });
  }
  const parsed = partnerPresignedSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_image', message: 'Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP dung lượng tối đa 2 MB.' });
  }
  const scope = `site-${req.params.siteId}`;
  const ext = mimeToExt[parsed.data.mimeType];
  const objectKey = `branding/${scope}/${randomUUID()}.${ext}`;
  try {
    const presigned = await generatePresignedUploadUrl(
      'images',
      objectKey,
      parsed.data.mimeType,
      { sitescope: scope, uploadedby: String(req.user?.id || 'partner') },
      300,
    );
    return res.status(200).json({
      ok: true,
      data: {
        uploadUrl: presigned.url,
        key: objectKey,
        path: `/api/branding-assets/${scope}/${objectKey.split('/').pop()}`,
        expiresInSeconds: presigned.expiresInSeconds,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// 2. Site-scoped confirmation of uploaded partner branding object in R2
router.post('/sites/:siteId/assets/confirm-upload', authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  if (!isR2Configured()) {
    return res.status(503).json({ ok: false, error: 'storage_not_configured', message: 'Máy chủ lưu trữ ảnh chưa được cấu hình.' });
  }
  const parsed = partnerConfirmSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'invalid_key' });
  }
  const scope = `site-${req.params.siteId}`;
  const scopedRe = new RegExp(`^branding\\/${scope}\\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.(png|jpg|webp))$`);
  const match = scopedRe.exec(parsed.data.key);
  if (!match) {
    return res.status(403).json({ ok: false, error: 'asset_ownership_denied', message: 'Bạn không có quyền xác nhận tệp này.' });
  }
  const fileName = match[1];
  const expectedExt = match[2];

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error('r2_timeout')), R2_TIMEOUT_MS);
  try {
    const signedGet = await generatePresignedDownloadUrl('images', parsed.data.key, 60);
    const r2Res = await fetch(signedGet.url, { method: 'GET', headers: { Range: 'bytes=0-15' }, signal: ac.signal });
    if (r2Res.status === 404 || !r2Res.ok) {
      return res.status(404).json({ ok: false, error: 'object_not_found' });
    }
    const bytes = new Uint8Array(await r2Res.arrayBuffer());
    const contentRange = r2Res.headers.get('content-range');
    const lenHeader = r2Res.headers.get('content-length');
    let totalSize = lenHeader ? Number(lenHeader) : bytes.length;
    if (contentRange) {
      const rangeTotal = Number(contentRange.split('/').pop());
      if (Number.isFinite(rangeTotal) && rangeTotal > 0) totalSize = rangeTotal;
    }
    if (totalSize <= 0 || totalSize > MAX_BRANDING_BYTES) {
      return res.status(400).json({ ok: false, error: 'invalid_size' });
    }
    const ct = r2Res.headers.get('content-type');
    if (ct && ct !== types[expectedExt]) {
      return res.status(400).json({ ok: false, error: 'invalid_image' });
    }
    if (detectBrandingImage(Buffer.from(bytes)) !== expectedExt) {
      return res.status(400).json({ ok: false, error: 'invalid_image' });
    }
    const assetPath = `/api/branding-assets/${scope}/${fileName}`;
    await logActivity(req.params.siteId, req.user?.id, req.user?.email, 'asset_uploaded', { path: assetPath });
    return res.status(200).json({ ok: true, data: { verified: true, key: parsed.data.key, path: assetPath } });
  } catch (err: any) {
    if (ac.signal.aborted) {
      return res.status(504).json({ ok: false, error: 'storage_timeout' });
    }
    return next(err);
  } finally {
    clearTimeout(timer);
  }
});

// Issue a short-lived preview token scoped strictly to this partner's assigned site
router.post('/sites/:siteId/preview-token', authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  const secret = previewSecret();
  if (!secret) return res.status(503).json({ ok: false, error: 'preview_unavailable' });
  try {
    const token = jwt.sign(
      {
        siteId: req.params.siteId,
        scope: 'white-label-preview',
        ...(req.user!.role === 'admin'
          ? { adminUserId: req.user!.id }
          : { partnerUserId: req.user!.id }),
      },
      secret,
      { algorithm: 'HS256', expiresIn: 900, audience: 'white-label-preview' },
    );
    await logActivity(req.params.siteId, req.user?.id, req.user?.email, 'preview_opened');
    return res.json({ ok: true, data: { token, expiresIn: 900 } });
  } catch (err) {
    return next(err);
  }
});

// Site-scoped analytics for Partner Domain Admin (strictly isolated to req.params.siteId)
router.get('/sites/:siteId/analytics', authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  try {
    const report = await querySiteAnalyticsReport({
      siteKeys: [String(req.params.siteId)],
      preset: typeof req.query.preset === 'string' ? req.query.preset : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      tz: typeof req.query.tz === 'string' ? req.query.tz : 'Asia/Seoul',
      includeComparison: false,
    });
    return res.json({ ok: true, data: report });
  } catch (err) {
    return next(err);
  }
});

// Partner Admin cannot modify UI version or auto-update configuration directly
router.put('/sites/:siteId/ui-version', authenticateJwt, (_req, res) => {
  return res.status(403).json({
    ok: false,
    error: 'forbidden',
    message: 'Chỉ quản trị viên VT AUTO mới có quyền thay đổi phiên bản giao diện.',
  });
});

export default router;
