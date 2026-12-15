import { Router } from 'express';
import { z } from 'zod';
import { query } from '../database/index.js';
import { authenticateJwt } from '../middleware/auth.middleware.js';
import { requireAdmin } from '../middleware/rbac.middleware.js';
import { brandingSchema, canonicalOrigin } from '../middleware/white-label.middleware.js';

const router = Router();
export const siteSchema = z.object({
  brand_key: z.string().trim().min(1).max(120),
  origin: z.string().max(500).refine(value => canonicalOrigin(value) !== null).nullable(),
  name: z.string().trim().min(1).max(120),
  enabled: z.boolean().optional(),
  status: z.enum(['draft', 'active', 'disabled']).optional(),
  branding: brandingSchema,
}).strict().refine(site => (site.status !== undefined || site.enabled !== undefined)
  && (site.status !== 'active' || site.origin !== null)
  && (site.enabled !== true || site.origin !== null)
  && (site.status === undefined || site.enabled === undefined || site.enabled === (site.status === 'active')));
router.use(authenticateJwt, requireAdmin);
router.get('/sites', async (_req, res, next) => {
  try {
    const result = await query('SELECT * FROM white_label_sites ORDER BY id');
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, data: result.rows });
  } catch (err) { return next(err); }
});
router.post('/sites', async (req, res, next) => {
  const parsed = siteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'invalid_site' });
  const { brand_key, origin, name, branding } = parsed.data;
  const status = parsed.data.status ?? (parsed.data.enabled ? 'active' : 'disabled');
  try {
    const result = await query('INSERT INTO white_label_sites (brand_key, origin, name, enabled, status, branding) VALUES ($1,$2,$3,$4,$5,$6::jsonb) RETURNING *', [brand_key, origin, name, status === 'active', status, JSON.stringify(branding)]);
    return res.status(201).json({ ok: true, data: result.rows[0] });
  } catch (err: any) {
    if (err.code === '23505') return res.status(409).json({ ok: false, error: err.constraint === 'white_label_sites_brand_key_key' ? 'brand_key_exists' : 'origin_exists' });
    return next(err);
  }
});
router.put('/sites/:id', async (req, res, next) => {
  const parsed = siteSchema.safeParse(req.body);
  if (!parsed.success || !/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ ok: false, error: 'invalid_site' });
  const { brand_key, origin, name, branding } = parsed.data;
  const status = parsed.data.status ?? (parsed.data.enabled ? 'active' : 'disabled');
  try {
    const result = await query('UPDATE white_label_sites SET brand_key=$1, origin=$2, name=$3, enabled=$4, status=$5, branding=$6::jsonb, updated_at=now() WHERE id=$7 RETURNING *', [brand_key, origin, name, status === 'active', status, JSON.stringify(branding), req.params.id]);
    if (!result.rows.length) return res.status(404).json({ ok: false, error: 'not_found' });
    return res.json({ ok: true, data: result.rows[0] });
  } catch (err: any) {
    if (err.code === '23505') return res.status(409).json({ ok: false, error: err.constraint === 'white_label_sites_brand_key_key' ? 'brand_key_exists' : 'origin_exists' });
    return next(err);
  }
});
export default router;
