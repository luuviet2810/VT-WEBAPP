import { Router } from 'express';
import { createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { query } from '../database/index.js';
import { config } from '../config/index.js';
import { authenticateJwt } from '../middleware/auth.middleware.js';
import { requireAdmin } from '../middleware/rbac.middleware.js';
import { publicBranding } from '../middleware/white-label.middleware.js';
import { resolveSiteUiVersion } from '../utils/uiVersionRegistry.js';

const router = Router();
const expiresIn = 900;
// A separate derived key prevents preview tokens from authenticating as admin JWTs.
function previewSecret(): string | null {
  const secret = config.jwt.secret;
  return secret ? createHmac('sha256', secret).update('white-label-preview-v1').digest('hex') : null;
}
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
router.post('/sites/:id/token', authenticateJwt, requireAdmin, async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ ok: false, error: 'invalid_site' });
  const secret = previewSecret();
  if (!secret) return res.status(503).json({ ok: false, error: 'preview_unavailable' });
  try {
    const result = await query('SELECT id FROM white_label_sites WHERE id=$1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ ok: false, error: 'not_found' });
    const token = jwt.sign({ siteId: req.params.id, scope: 'white-label-preview' }, secret, { algorithm: 'HS256', expiresIn, audience: 'white-label-preview' });
    return res.json({ ok: true, data: { token, expiresIn } });
  } catch (err) { return next(err); }
});
router.get('/branding', async (req, res, next) => {
  const secret = previewSecret();
  if (!secret) return res.status(503).json({ ok: false, error: 'preview_unavailable' });
  const match = /^Bearer ([^\s]+)$/.exec(req.get('Authorization') || '');
  let siteId: string;
  let partnerUserId: string | null = null;
  let adminUserId: string | null = null;
  try {
    const payload = jwt.verify(match?.[1] || '', secret, { algorithms: ['HS256'], audience: 'white-label-preview' });
    if (typeof payload === 'string' || payload.scope !== 'white-label-preview' || typeof payload.siteId !== 'string' || !/^[1-9]\d{0,17}$/.test(payload.siteId)) throw new Error('invalid');
    siteId = payload.siteId;
    if (typeof payload.adminUserId === 'string' && payload.adminUserId) {
      adminUserId = payload.adminUserId;
    } else if (typeof payload.partnerUserId === 'string' && payload.partnerUserId) {
      partnerUserId = payload.partnerUserId;
    }
  } catch { return res.status(401).json({ ok: false, error: 'invalid_preview_token' }); }
  try {
    if (adminUserId) {
      const adminAccess = await query(
        `SELECT 1 FROM public.users WHERE id = $1 AND role = 'admin' AND disabled = false LIMIT 1`,
        [adminUserId],
      );
      if (!adminAccess.rows.length) {
        return res.status(401).json({ ok: false, error: 'preview_access_revoked' });
      }
    } else if (partnerUserId) {
      const access = await query(
        `SELECT 1
         FROM public.white_label_site_members m
         JOIN public.users u ON u.id = m.user_id
         WHERE m.site_id = $1 AND m.user_id = $2 AND m.status = 'active' AND u.role IN ('partner', 'staff') AND u.disabled = false
         LIMIT 1`,
        [siteId, partnerUserId],
      );
      if (!access.rows.length) {
        return res.status(401).json({ ok: false, error: 'preview_access_revoked' });
      }
    }
    const result = await query('SELECT id, brand_key, name, branding, ui_version, previous_ui_version, auto_update_ui FROM white_label_sites WHERE id=$1', [siteId]);
    const site = result.rows[0];
    if (!site) return res.status(404).json({ ok: false, error: 'not_found' });
    const resolvedUi = resolveSiteUiVersion(site.ui_version, site.brand_key, false, Boolean(site.auto_update_ui));
    return res.json({
      ok: true,
      data: {
        id: site.id,
        brand_key: site.brand_key,
        name: site.name,
        uiVersion: resolvedUi.id,
        uiFamily: resolvedUi.family,
        autoUpdateUi: Boolean(site.auto_update_ui),
        branding: publicBranding(site.branding),
        preview: true,
      },
    });
  } catch (err) { return next(err); }
});
export default router;
