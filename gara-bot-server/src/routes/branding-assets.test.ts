import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import express from 'express';
import { createBrandingAssetsRouter, detectBrandingImage, type BrandingAssetsDeps } from './branding-assets.routes.js';

function baseDeps(overrides: Partial<BrandingAssetsDeps> = {}): BrandingAssetsDeps {
  const objects = new Map<string, { body: Buffer; type: string }>();
  return {
    authenticate(req, _res, next) {
      if (req.get('x-test-role')) {
        req.user = {
          id: '1',
          name: '',
          email: '',
          role: req.get('x-test-role') as 'admin' | 'staff',
          status: 'approved',
          disabled: false,
        };
      }
      next();
    },
    configured: () => true,
    async presignPut(objectKey, mimeType) {
      return { uploadUrl: `https://r2.test/${objectKey}?type=${encodeURIComponent(mimeType)}`, expiresInSeconds: 300 };
    },
    async presignGet(objectKey) {
      return `https://r2.test/${objectKey}`;
    },
    async fetchObject(signedUrl) {
      const key = new URL(signedUrl).pathname.slice(1);
      const entry = objects.get(key);
      if (!entry) return { status: 404, ok: false, contentType: null, contentLength: null, contentRange: null, bytes: new Uint8Array() };
      return { status: 200, ok: true, contentType: entry.type, contentLength: entry.body.length, contentRange: null, bytes: new Uint8Array(entry.body) };
    },
    async put(key, body, type) {
      objects.set(`branding/${key}`, { body, type });
    },
    async get(key) {
      return objects.get(`branding/${key}`)?.body;
    },
    ...overrides,
  };
}

test('branding uploads only recognize supported image signatures', () => {
  assert.equal(detectBrandingImage(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'png');
  assert.equal(detectBrandingImage(Buffer.from([255, 216, 255])), 'jpg');
  assert.equal(detectBrandingImage(Buffer.from('RIFF0000WEBP')), 'webp');
  assert.equal(detectBrandingImage(Buffer.from('<svg onload=alert(1)>')), null);
  assert.equal(detectBrandingImage(Buffer.from([137, 80, 78])), null);
});

test('presigned branding upload, confirmation, site-scoped delivery, and security checks', async () => {
  const objects = new Map<string, { body: Buffer; type: string }>();
  const app = express();
  app.use(express.json());
  app.use('/api/branding-assets', createBrandingAssetsRouter(baseDeps({
    async fetchObject(signedUrl) {
      const key = new URL(signedUrl).pathname.slice(1);
      const entry = objects.get(key);
      if (!entry) return { status: 404, ok: false, contentType: null, contentLength: null, contentRange: null, bytes: new Uint8Array() };
      return { status: 200, ok: true, contentType: entry.type, contentLength: entry.body.length, contentRange: null, bytes: new Uint8Array(entry.body) };
    },
  })));
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as import('net').AddressInfo).port}`;
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  try {
    assert.equal((await fetch(`${base}/api/branding-assets/presigned-upload`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ siteId: '1', fileName: 'logo.png', fileSize: 100, mimeType: 'image/png' }),
    })).status, 401);
    assert.equal((await fetch(`${base}/api/branding-assets/presigned-upload`, {
      method: 'POST',
      headers: { 'x-test-role': 'staff', 'content-type': 'application/json' },
      body: JSON.stringify({ siteId: '1', fileName: 'logo.png', fileSize: 100, mimeType: 'image/png' }),
    })).status, 403);

    assert.equal((await fetch(`${base}/api/branding-assets/presigned-upload`, {
      method: 'POST',
      headers: { 'x-test-role': 'admin', 'content-type': 'application/json' },
      body: JSON.stringify({ siteId: '1', fileName: 'logo.png', fileSize: 2 * 1024 * 1024 + 1, mimeType: 'image/png' }),
    })).status, 400);

    const preRes = await fetch(`${base}/api/branding-assets/presigned-upload`, {
      method: 'POST',
      headers: { 'x-test-role': 'admin', 'content-type': 'application/json' },
      body: JSON.stringify({ siteId: '1', fileName: 'logo.png', fileSize: png.length, mimeType: 'image/png' }),
    });
    assert.equal(preRes.status, 200);
    const { data: pre } = await preRes.json() as { data: { uploadUrl: string; key: string; path: string } };
    assert.match(pre.key, /^branding\/site-1\/[a-f0-9-]+\.png$/);
    assert.match(pre.path, /^\/api\/branding-assets\/site-1\/[a-f0-9-]+\.png$/);

    assert.equal((await fetch(`${base}/api/branding-assets/confirm-upload`, {
      method: 'POST',
      headers: { 'x-test-role': 'admin', 'content-type': 'application/json' },
      body: JSON.stringify({ key: pre.key }),
    })).status, 404);

    assert.equal((await fetch(`${base}/api/branding-assets/confirm-upload`, {
      method: 'POST',
      headers: { 'x-test-role': 'admin', 'content-type': 'application/json' },
      body: JSON.stringify({ key: 'vehicles/123/secret.png' }),
    })).status, 400);
    assert.equal((await fetch(`${base}/api/branding-assets/vehicles/secret.png`)).status, 404);

    objects.set(pre.key, { body: png, type: 'image/png' });

    const confRes = await fetch(`${base}/api/branding-assets/confirm-upload`, {
      method: 'POST',
      headers: { 'x-test-role': 'admin', 'content-type': 'application/json' },
      body: JSON.stringify({ key: pre.key }),
    });
    assert.equal(confRes.status, 200);

    const imgRes = await fetch(base + pre.path);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/png');
    assert.equal(imgRes.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(Buffer.from(await imgRes.arrayBuffer()), png);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  }
});

test('async R2 upload completes after request body finishes, stalled R2 returns 504, and client abort cancels R2', async () => {
  let abortedByClient = false;
  let mode: 'async_ok' | 'stall' | 'wait_abort' = 'async_ok';
  const app = express();
  app.use('/api/branding-assets', createBrandingAssetsRouter(baseDeps({
    r2TimeoutMs: 80,
    backendDeadlineMs: 150,
    async put(_key, _body, _type, signal) {
      if (mode === 'async_ok') {
        await new Promise(resolve => setTimeout(resolve, 25));
        assert.equal(signal?.aborted, false);
        return;
      }
      if (mode === 'stall') {
        await new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }
      if (mode === 'wait_abort') {
        await new Promise<void>(resolve => {
          signal?.addEventListener('abort', () => {
            abortedByClient = true;
            resolve();
          });
        });
      }
    },
    async get() { return undefined; },
  })));

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as import('net').AddressInfo).port}`;
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  try {
    mode = 'async_ok';
    const okRes = await fetch(`${base}/api/branding-assets`, {
      method: 'POST',
      headers: { 'x-test-role': 'admin', 'content-type': 'image/png' },
      body: new Uint8Array(png),
    });
    assert.equal(okRes.status, 201);

    mode = 'stall';
    const stallRes = await fetch(`${base}/api/branding-assets`, {
      method: 'POST',
      headers: { 'x-test-role': 'admin', 'content-type': 'image/png' },
      body: new Uint8Array(png),
    });
    assert.equal(stallRes.status, 504);

    mode = 'wait_abort';
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 20);
    await assert.rejects(
      fetch(`${base}/api/branding-assets`, {
        method: 'POST',
        headers: { 'x-test-role': 'admin', 'content-type': 'image/png' },
        body: new Uint8Array(png),
        signal: ac.signal,
      }),
    );
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.equal(abortedByClient, true);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  }
});
