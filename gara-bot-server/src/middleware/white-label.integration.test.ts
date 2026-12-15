import { strict as assert } from 'node:assert';
import { after, before, test } from 'node:test';
import pg from 'pg';
import jwt from 'jsonwebtoken';
import type { Server } from 'node:http';

process.env.DATABASE_URL = 'postgres://test:test@localhost/test';
process.env.JWT_SECRET = 'white-label-test-secret';
process.env.PUBLIC_REQUEST_ALLOWED_ORIGINS = 'https://legacy.example';
const originalQuery = pg.Pool.prototype.query;
// Mock the database boundary while exercising the actual Express routes and middleware.
(pg.Pool.prototype as any).query = async (sql: string, params: unknown[]) => {
  if (sql.includes('FROM white_label_sites WHERE origin')) {
    const origin = params[0];
    return { rows: origin === 'https://legacy.example' || origin === 'https://partner.example'
      ? [{ id: '1', brand_key: 'test', origin, name: 'Test', enabled: true, branding: {} }] : [] };
  }
  if (sql.includes('FROM users')) return { rows: [{ id: '1', name: 'Staff', email: 'staff@example.test', role: 'staff', status: 'approved', disabled: false }] };
  throw new Error(`Unexpected query: ${sql}`);
};
let server: Server;
let base: string;
before(async () => {
  const { app } = await import('../index.js');
  await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}`;
});
after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  pg.Pool.prototype.query = originalQuery;
  const { closeDatabasePool } = await import('../database/index.js');
  await closeDatabasePool();
});

test('branding fails closed for missing, unknown and disabled origins', async () => {
  for (const origin of [undefined, 'https://unknown.example', 'https://disabled.example']) {
    const response = await fetch(`${base}/api/public/branding`, { headers: origin ? { Origin: origin } : {} });
    assert.equal(response.status, 403);
    assert.match(response.headers.get('vary') || '', /Origin/i);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('access-control-allow-origin'), origin || null);
  }
});

test('enabled mapped branding is isolated by origin and uncacheable', async () => {
  const response = await fetch(`${base}/api/public/branding`, { headers: { Origin: 'https://partner.example' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://partner.example');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(response.headers.get('vary') || '', /Origin/i);
  assert.equal((await response.json() as any).data.origin, 'https://partner.example');
});

test('same-origin branding selector is public-only and never overrides an Origin header', async () => {
  const selected = await fetch(`${base}/api/public/branding?origin=${encodeURIComponent('https://partner.example')}`);
  assert.equal(selected.status, 200);
  assert.equal((await selected.json() as any).data.origin, 'https://partner.example');
  const unknown = await fetch(`${base}/api/public/branding?origin=${encodeURIComponent('https://unknown.example')}`);
  assert.equal(unknown.status, 403);
  const mismatched = await fetch(`${base}/api/public/branding?origin=${encodeURIComponent('https://partner.example')}`, { headers: { Origin: 'https://unknown.example' } });
  assert.equal(mismatched.status, 403);
});

test('legacy vehicle request remains independent of site mappings and Origin', async () => {
  for (const origin of [undefined, 'https://legacy.example', 'https://unknown.example']) {
    const response = await fetch(`${base}/api/public/vehicle-requests`, { method: 'POST', headers: { ...(origin ? { Origin: origin } : {}), 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(response.status, 400);
    assert.equal((await response.json() as any).error, 'missing_idempotency_key');
    assert.equal(response.headers.get('access-control-allow-origin'), origin || null);
  }
});

test('preview bearer credentials cannot submit vehicle requests', async () => {
  const token = jwt.sign({ scope: 'white-label-preview' }, 'test');
  const response = await fetch(`${base}/api/public/vehicle-requests`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(response.status, 403);
  assert.equal((await response.json() as any).error, 'preview_write_forbidden');
});

test('branding administration rejects unauthenticated and staff callers', async () => {
  const unauth = await fetch(`${base}/api/branding/sites`);
  assert.equal(unauth.status, 401);
  const token = jwt.sign({ id: '1' }, 'white-label-test-secret');
  const staff = await fetch(`${base}/api/branding/sites`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(staff.status, 403);
});
