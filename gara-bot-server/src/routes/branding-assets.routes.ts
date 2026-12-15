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
const R2_TIMEOUT_MS = 15_000;
const BACKEND_DEADLINE_MS = 20_000;

export function createBrandingAssetsRouter(deps: { authenticate: RequestHandler; configured: () => boolean; put: (key: string, body: Buffer, type: string, signal?: AbortSignal) => Promise<void>; get: (key: string, signal?: AbortSignal) => Promise<Uint8Array | undefined>; r2TimeoutMs?: number; backendDeadlineMs?: number }) {
const r2TimeoutMs = deps.r2TimeoutMs ?? R2_TIMEOUT_MS;
const backendDeadlineMs = deps.backendDeadlineMs ?? BACKEND_DEADLINE_MS;
const router = Router();
router.post('/', deps.authenticate, requireAdmin, raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '2mb' }), async (req, res, next) => {
  if (!deps.configured()) return res.status(503).json({ ok: false, error: 'storage_not_configured', message: 'Máy chủ lưu trữ ảnh chưa được cấu hình.' });
  if (!Buffer.isBuffer(req.body)) return res.status(400).json({ ok: false, error: 'invalid_image', message: 'Dữ liệu ảnh không hợp lệ.' });
  const ext = detectBrandingImage(req.body);
  if (!ext || req.get('content-type') !== types[ext]) return res.status(400).json({ ok: false, error: 'invalid_image', message: 'Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP hợp lệ.' });
  const key = `${randomUUID()}.${ext}`;
  const ac = new AbortController();
  const r2Timer = setTimeout(() => ac.abort(new Error('r2_timeout')), r2TimeoutMs);
  const backendTimer = setTimeout(() => {
    ac.abort(new Error('backend_deadline'));
    if (!res.headersSent) {
      res.status(504).json({ ok: false, error: 'storage_timeout', message: 'Yêu cầu tải ảnh vượt quá thời gian xử lý. Vui lòng thử lại.' });
    }
  }, backendDeadlineMs);
  const onResClose = () => { if (!res.writableEnded) ac.abort(new Error('client_aborted')); };
  res.on('close', onResClose);
  try {
    await deps.put(key, req.body, types[ext], ac.signal);
    if (res.headersSent) return;
    return res.status(201).json({ ok: true, data: { path: `/api/branding-assets/${key}` } });
  } catch (err: any) {
    if (res.headersSent) return;
    const reason = String(ac.signal.reason || '');
    if (reason.includes('client_aborted')) return;
    if ((ac.signal.aborted && err?.name === 'AbortError') || reason.includes('r2_timeout') || reason.includes('backend_deadline')) {
      return res.status(504).json({ ok: false, error: 'storage_timeout', message: 'Tải ảnh lên máy chủ lưu trữ bị quá thời gian. Vui lòng thử lại.' });
    }
    return next(err);
  } finally {
    clearTimeout(r2Timer);
    clearTimeout(backendTimer);
    res.off('close', onResClose);
  }
});
router.get('/:key', async (req, res, next) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|webp)$/.test(req.params.key)) return res.sendStatus(404);
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error('r2_timeout')), r2TimeoutMs);
  try {
    const bytes = await deps.get(req.params.key, ac.signal);
    res.set({ 'Content-Type': types[req.params.key.split('.').pop()!], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    if (!bytes) return res.sendStatus(404);
    return res.send(Buffer.from(bytes));
  } catch (err: any) {
    if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) return res.sendStatus(404);
    if (ac.signal.aborted) return res.status(504).json({ ok: false, error: 'storage_timeout', message: 'Đọc ảnh từ máy chủ lưu trữ bị quá thời gian.' });
    return next(err);
  } finally {
    clearTimeout(timer);
  }
});
return router;
}
export default createBrandingAssetsRouter({
  authenticate: authenticateJwt,
  configured: isR2Configured,
  async put(key, body, type, signal) {
    await getR2Client().send(new PutObjectCommand({ Bucket: resolveBucketName('images'), Key: `branding/${key}`, Body: body, ContentType: type }), { abortSignal: signal });
  },
  async get(key, signal) {
    const object = await getR2Client().send(new GetObjectCommand({ Bucket: resolveBucketName('images'), Key: `branding/${key}` }), { abortSignal: signal });
    return object.Body?.transformToByteArray();
  },
});
