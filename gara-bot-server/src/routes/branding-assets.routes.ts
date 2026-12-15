import { Buffer } from 'node:buffer';
import { Router, raw, type RequestHandler } from 'express';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { authenticateJwt } from '../middleware/auth.middleware.js';
import { requireAdmin } from '../middleware/rbac.middleware.js';
import {
  generatePresignedDownloadUrl,
  generatePresignedUploadUrl,
  getR2Client,
  isR2Configured,
  resolveBucketName,
} from '../storage/r2.service.js';

const types: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const mimeToExt: Record<string, 'png' | 'jpg' | 'webp'> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const MAX_BRANDING_BYTES = 2 * 1024 * 1024;
const R2_TIMEOUT_MS = 15_000;
const BACKEND_DEADLINE_MS = 20_000;

const SITE_SCOPED_KEY_RE =
  /^branding\/(site-[1-9]\d{0,17}|draft)\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|webp))$/;
const LEGACY_FILE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|webp)$/;

const presignedBrandingSchema = z.object({
  siteId: z.string().regex(/^[1-9]\d{0,17}$/).optional().nullable(),
  fileName: z.string().trim().min(1).max(255),
  fileSize: z.number().int().positive().max(MAX_BRANDING_BYTES),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
});

const confirmBrandingSchema = z.object({
  key: z.string().regex(SITE_SCOPED_KEY_RE),
});

export function detectBrandingImage(data: Buffer): string | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export interface BrandingAssetsDeps {
  authenticate: RequestHandler;
  configured: () => boolean;
  presignPut: (objectKey: string, mimeType: string, metadata: Record<string, string>) => Promise<{ uploadUrl: string; expiresInSeconds: number }>;
  presignGet: (objectKey: string) => Promise<string>;
  fetchObject: (signedUrl: string, opts: { range?: string; signal?: AbortSignal }) => Promise<{ status: number; ok: boolean; contentType: string | null; contentLength: number | null; contentRange: string | null; bytes: Uint8Array }>;
  put?: (key: string, body: Buffer, type: string, signal?: AbortSignal) => Promise<void>;
  get?: (key: string, signal?: AbortSignal) => Promise<Uint8Array | undefined>;
  r2TimeoutMs?: number;
  backendDeadlineMs?: number;
}

export function createBrandingAssetsRouter(deps: BrandingAssetsDeps) {
  const r2TimeoutMs = deps.r2TimeoutMs ?? R2_TIMEOUT_MS;
  const backendDeadlineMs = deps.backendDeadlineMs ?? BACKEND_DEADLINE_MS;
  const router = Router();

  // 1. Presigned PUT URL for direct browser -> R2 branding upload (matches vehicle image architecture)
  router.post('/presigned-upload', deps.authenticate, requireAdmin, async (req, res, next) => {
    if (!deps.configured()) {
      return res.status(503).json({ ok: false, error: 'storage_not_configured', message: 'Máy chủ lưu trữ ảnh chưa được cấu hình.' });
    }
    const parsed = presignedBrandingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'invalid_image', message: 'Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP dung lượng tối đa 2 MB.' });
    }
    const { siteId, mimeType } = parsed.data;
    const ext = mimeToExt[mimeType];
    const scope = siteId ? `site-${siteId}` : 'draft';
    const objectKey = `branding/${scope}/${randomUUID()}.${ext}`;
    try {
      const presigned = await deps.presignPut(objectKey, mimeType, {
        sitescope: scope,
        uploadedby: String((req as any).user?.id || 'admin'),
      });
      return res.status(200).json({
        ok: true,
        data: {
          uploadUrl: presigned.uploadUrl,
          key: objectKey,
          path: `/api/branding-assets/${scope}/${objectKey.split('/').pop()}`,
          expiresInSeconds: presigned.expiresInSeconds,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // 2. Confirm uploaded branding object in R2 (existence, size <= 2MB, MIME & magic-byte header)
  router.post('/confirm-upload', deps.authenticate, requireAdmin, async (req, res, next) => {
    if (!deps.configured()) {
      return res.status(503).json({ ok: false, error: 'storage_not_configured', message: 'Máy chủ lưu trữ ảnh chưa được cấu hình.' });
    }
    const parsed = confirmBrandingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'invalid_key', message: 'Định danh ảnh thương hiệu không hợp lệ.' });
    }
    const { key } = parsed.data;
    const match = SITE_SCOPED_KEY_RE.exec(key)!;
    const scope = match[1];
    const fileName = match[2];
    const expectedExt = match[3];

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error('r2_timeout')), r2TimeoutMs);
    const onResClose = () => { if (!res.writableEnded) ac.abort(new Error('client_aborted')); };
    res.on('close', onResClose);

    try {
      const signedGetUrl = await deps.presignGet(key);
      const obj = await deps.fetchObject(signedGetUrl, { range: 'bytes=0-15', signal: ac.signal });
      if (obj.status === 404 || !obj.ok) {
        return res.status(404).json({ ok: false, error: 'object_not_found', message: 'Không tìm thấy ảnh đã tải lên trên máy chủ lưu trữ.' });
      }
      let totalSize = obj.contentLength ?? obj.bytes.length;
      if (obj.contentRange) {
        const rangeTotal = Number(obj.contentRange.split('/').pop());
        if (Number.isFinite(rangeTotal) && rangeTotal > 0) totalSize = rangeTotal;
      }
      if (totalSize <= 0 || totalSize > MAX_BRANDING_BYTES) {
        return res.status(400).json({ ok: false, error: 'invalid_size', message: 'Dung lượng ảnh vượt quá giới hạn 2 MB.' });
      }
      if (obj.contentType && obj.contentType !== types[expectedExt]) {
        return res.status(400).json({ ok: false, error: 'invalid_image', message: 'Định dạng ảnh không khớp với loại tệp cho phép.' });
      }
      const detected = detectBrandingImage(Buffer.from(obj.bytes));
      if (detected !== expectedExt) {
        return res.status(400).json({ ok: false, error: 'invalid_image', message: 'Nội dung tệp không phải ảnh PNG, JPEG hoặc WebP hợp lệ.' });
      }
      return res.status(200).json({
        ok: true,
        data: {
          verified: true,
          key,
          path: `/api/branding-assets/${scope}/${fileName}`,
        },
      });
    } catch (err: any) {
      if (res.headersSent) return;
      if (ac.signal.aborted && String(ac.signal.reason || '').includes('r2_timeout')) {
        return res.status(504).json({ ok: false, error: 'storage_timeout', message: 'Xác minh ảnh trên máy chủ lưu trữ bị quá thời gian.' });
      }
      return next(err);
    } finally {
      clearTimeout(timer);
      res.off('close', onResClose);
    }
  });

  // Legacy direct upload endpoint (kept for unit-test / backward compatibility)
  if (deps.put) {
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
        await deps.put!(key, req.body, types[ext], ac.signal);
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
  }

  async function serveBrandingKey(objectKey: string, ext: string, res: any, next: any) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error('r2_timeout')), r2TimeoutMs);
    try {
      if (deps.get && !objectKey.includes('/', 'branding/'.length)) {
        const bytes = await deps.get(objectKey.slice('branding/'.length), ac.signal);
        res.set({
          'Content-Type': types[ext],
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        });
        if (!bytes) return res.sendStatus(404);
        return res.send(Buffer.from(bytes));
      }

      const signedGetUrl = await deps.presignGet(objectKey);
      const obj = await deps.fetchObject(signedGetUrl, { signal: ac.signal });
      if (obj.status === 404 || !obj.ok) return res.sendStatus(404);
      res.set({
        'Content-Type': types[ext],
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      });
      return res.send(Buffer.from(obj.bytes));
    } catch (err: any) {
      if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) return res.sendStatus(404);
      if (ac.signal.aborted) return res.status(504).json({ ok: false, error: 'storage_timeout', message: 'Đọc ảnh từ máy chủ lưu trữ bị quá thời gian.' });
      return next(err);
    } finally {
      clearTimeout(timer);
    }
  }

  // Serve site-scoped branding assets: /api/branding-assets/site-1/<uuid>.png or /api/branding-assets/draft/<uuid>.png
  router.get('/:scope/:file', async (req, res, next) => {
    const objectKey = `branding/${req.params.scope}/${req.params.file}`;
    const match = SITE_SCOPED_KEY_RE.exec(objectKey);
    if (!match) return res.sendStatus(404);
    return serveBrandingKey(objectKey, match[3], res, next);
  });

  // Serve legacy flat branding assets: /api/branding-assets/<uuid>.png
  router.get('/:key', async (req, res, next) => {
    if (!LEGACY_FILE_RE.test(req.params.key)) return res.sendStatus(404);
    const ext = req.params.key.split('.').pop()!;
    return serveBrandingKey(`branding/${req.params.key}`, ext, res, next);
  });

  return router;
}

export default createBrandingAssetsRouter({
  authenticate: authenticateJwt,
  configured: isR2Configured,
  async presignPut(objectKey, mimeType, metadata) {
    const res = await generatePresignedUploadUrl('images', objectKey, mimeType, metadata, 300);
    return { uploadUrl: res.url, expiresInSeconds: res.expiresInSeconds };
  },
  async presignGet(objectKey) {
    const res = await generatePresignedDownloadUrl('images', objectKey, 300);
    return res.url;
  },
  async fetchObject(signedUrl, { range, signal }) {
    const headers: Record<string, string> = {};
    if (range) headers.Range = range;
    const res = await fetch(signedUrl, { method: 'GET', headers, signal });
    const bytes = new Uint8Array(await res.arrayBuffer());
    const lenHeader = res.headers.get('content-length');
    return {
      status: res.status,
      ok: res.ok,
      contentType: res.headers.get('content-type'),
      contentLength: lenHeader ? Number(lenHeader) : null,
      contentRange: res.headers.get('content-range'),
      bytes,
    };
  },
  async put(key, body, type, signal) {
    await getR2Client().send(new PutObjectCommand({ Bucket: resolveBucketName('images'), Key: `branding/${key}`, Body: body, ContentType: type }), { abortSignal: signal });
  },
});
