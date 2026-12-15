import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import express from 'express';
import { createBrandingAssetsRouter, detectBrandingImage } from './branding-assets.routes.js';

test('branding uploads only recognize supported image signatures', () => {
  assert.equal(detectBrandingImage(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'png');
  assert.equal(detectBrandingImage(Buffer.from([255, 216, 255])), 'jpg');
  assert.equal(detectBrandingImage(Buffer.from('RIFF0000WEBP')), 'webp');
  assert.equal(detectBrandingImage(Buffer.from('<svg onload=alert(1)>')), null);
  assert.equal(detectBrandingImage(Buffer.from([137, 80, 78])), null);
});

test('admin upload and public image retrieval enforce validation and limits', async () => {
  const objects = new Map<string, Buffer>();
  const app = express();
  app.use('/api/branding-assets', createBrandingAssetsRouter({
    authenticate(req, _res, next) {
      if (req.get('x-test-role')) req.user = { id: '1', name: '', email: '', role: req.get('x-test-role') as 'admin' | 'staff', status: 'approved', disabled: false };
      next();
    },
    configured: () => true,
    async put(key, body) { objects.set(key, body); },
    async get(key) { return objects.get(key); },
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as import('net').AddressInfo).port}`;
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const upload = (role: string, body: Buffer, type = 'image/png') => fetch(`${base}/api/branding-assets`, { method: 'POST', headers: { 'x-test-role': role, 'content-type': type }, body: new Uint8Array(body) });
  try {
    assert.equal((await upload('', png)).status, 401);
    assert.equal((await upload('staff', png)).status, 403);
    assert.equal((await upload('admin', Buffer.from('<svg>'))).status, 400);
    assert.equal((await upload('admin', png, 'image/jpeg')).status, 400);
    assert.equal((await upload('admin', Buffer.alloc(2 * 1024 * 1024 + 1))).status, 413);
    const response = await upload('admin', png);
    assert.equal(response.status, 201);
    const { data } = await response.json() as { data: { path: string } };
    assert.match(data.path, /^\/api\/branding-assets\/[a-f0-9-]+\.png$/);
    const result = await fetch(base + data.path);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('content-type'), 'image/png');
    assert.equal(result.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), png);
    assert.equal((await fetch(base + '/api/branding-assets/../../secret')).status, 404);
  } finally { await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())); }
});
