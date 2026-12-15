import { strict as assert } from 'node:assert';
import { after, before, test } from 'node:test';
import type { Server } from 'node:http';
import express from 'express';
import pg from 'pg';
import jwt from 'jsonwebtoken';
import { createHmac } from 'node:crypto';

process.env.DATABASE_URL = 'postgres://test:test@localhost/test';
process.env.JWT_SECRET = 'preview-test-secret';
const original = pg.Pool.prototype.query;
let role = 'admin';
(pg.Pool.prototype as any).query = async (sql: string, params: unknown[]) => {
  if (sql.includes('FROM users')) return { rows: [{ id: '1', role, status: 'approved', disabled: false }] };
  if (sql.includes('FROM white_label_sites')) return { rows: params[0] === '42' ? [{ id: '42', name: 'Draft', enabled: false, origin: null, branding: { siteName: 'Preview', secret: 'hidden' } }] : [] };
  throw new Error('Unexpected query');
};
let server: Server;
let base: string;
before(async () => {
  const { default: router } = await import('./preview.routes.js');
  const app = express(); app.use('/api/preview', router);
  await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}/api/preview`;
});
after(async () => {
  await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  pg.Pool.prototype.query = original;
  const { closeDatabasePool } = await import('../database/index.js'); await closeDatabasePool();
});
test('preview issuance requires admin and returns scoped sanitized draft', async () => {
  const admin = jwt.sign({ id: '1' }, 'preview-test-secret');
  const issue = (auth?: string) => fetch(`${base}/sites/42/token`, { method: 'POST', headers: auth ? { Authorization: `Bearer ${auth}` } : {} });
  assert.equal((await issue()).status, 401);
  role = 'staff'; assert.equal((await issue(admin)).status, 403); role = 'admin';
  const response = await issue(admin); assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
  const { data } = await response.json() as any;
  assert.equal(data.expiresIn, 900);
  const branding = await fetch(`${base}/branding`, { headers: { Authorization: `Bearer ${data.token}` } });
  assert.equal(branding.status, 200);
  assert.deepEqual((await branding.json() as any).data.branding, { siteName: 'Preview' });
  assert.equal((await fetch(`${base}/branding`, { headers: { Authorization: `Bearer ${admin}` } })).status, 401);
  assert.equal((await fetch(`${base}/branding`, { headers: { Authorization: `Bearer ${data.token}x` } })).status, 401);
  assert.equal((await issue(data.token)).status, 401);
  const secret = createHmac('sha256', 'preview-test-secret').update('white-label-preview-v1').digest('hex');
  const expired = jwt.sign({ siteId: '42', scope: 'white-label-preview', exp: Math.floor(Date.now() / 1000) - 1 }, secret, { audience: 'white-label-preview' });
  assert.equal((await fetch(`${base}/branding`, { headers: { Authorization: `Bearer ${expired}` } })).status, 401);
  const missing = jwt.sign({ siteId: '43', scope: 'white-label-preview' }, secret, { audience: 'white-label-preview', expiresIn: 900 });
  assert.equal((await fetch(`${base}/branding`, { headers: { Authorization: `Bearer ${missing}` } })).status, 404);
});
