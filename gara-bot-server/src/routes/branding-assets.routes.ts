import { Buffer } from 'node:buffer';
import { Router, raw, type RequestHandler } from 'express';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { authenticateJwt } from '../middleware/auth.middleware.js';
import { requireAdmin } from '../middleware/rbac.middleware.js';
import { getR2Client, isR2Configured, resolveBucketName } from '../storage/r2.service.js';

const types: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
export function detectBrandingImage(data: Buffer): string | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}
export function createBrandingAssetsRouter(deps: { authenticate: RequestHandler; configured: () => boolean; put: (key: string, body: Buffer, type: string) => Promise<void>; get: (key: string) => Promise<Uint8Array | undefined> }) {
const router = Router();
router.post('/', deps.authenticate, requireAdmin, raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '2mb' }), async (req, res, next) => {
  if (!deps.configured()) return res.status(503).json({ ok: false, error: 'storage_not_configured' });
  if (!Buffer.isBuffer(req.body)) return res.status(400).json({ ok: false, error: 'invalid_image' });
  const ext = detectBrandingImage(req.body);
  if (!ext || req.get('content-type') !== types[ext]) return res.status(400).json({ ok: false, error: 'invalid_image' });
  const key = `${randomUUID()}.${ext}`;
  try {
    await deps.put(key, req.body, types[ext]);
    return res.status(201).json({ ok: true, data: { path: `/api/branding-assets/${key}` } });
  } catch (err) { return next(err); }
});
router.get('/:key', async (req, res, next) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|webp)$/.test(req.params.key)) return res.sendStatus(404);
  try {
    const bytes = await deps.get(req.params.key);
    res.set({ 'Content-Type': types[req.params.key.split('.').pop()!], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    if (!bytes) return res.sendStatus(404);
    return res.send(Buffer.from(bytes));
  } catch (err: any) { if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) return res.sendStatus(404); return next(err); }
});
return router;
}
export default createBrandingAssetsRouter({
  authenticate: authenticateJwt,
  configured: isR2Configured,
  async put(key, body, type) {
    await getR2Client().send(new PutObjectCommand({ Bucket: resolveBucketName('images'), Key: `branding/${key}`, Body: body, ContentType: type }));
  },
  async get(key) {
    const object = await getR2Client().send(new GetObjectCommand({ Bucket: resolveBucketName('images'), Key: `branding/${key}` }));
    return object.Body?.transformToByteArray();
  },
});
