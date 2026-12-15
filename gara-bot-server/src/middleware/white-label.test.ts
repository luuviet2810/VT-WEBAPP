import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import { brandingSchema, canonicalOrigin, publicBranding, requirePublicSite, rejectPreviewCredentials, requireLegacyVehicleRequestOrigin, isAllowedLegacyRequestOrigin } from './white-label.middleware.js';
import { siteSchema } from '../routes/branding.routes.js';

test('site validation accepts provisional origins and requires a brand key', () => {
  const site = { brand_key: 't-auto', origin: null, name: 'T-auto', enabled: false, branding: {} };
  assert.equal(siteSchema.safeParse(site).success, true);
  assert.equal(siteSchema.safeParse({ ...site, brand_key: ' ' }).success, false);
  assert.equal(siteSchema.safeParse({ ...site, origin: 'https://example.com/' }).success, false);
  assert.equal(siteSchema.safeParse({ ...site, origin: 'https://example.com' }).success, true);
});

test('site lifecycle requires an origin for active sites and rejects conflicting state', () => {
  const site = { brand_key: 't_auto', origin: null, name: 'T-auto', status: 'draft', branding: {} };
  assert.equal(siteSchema.safeParse(site).success, true);
  assert.equal(siteSchema.safeParse({ ...site, status: 'disabled' }).success, true);
  assert.equal(siteSchema.safeParse({ ...site, status: 'active' }).success, false);
  assert.equal(siteSchema.safeParse({ ...site, status: 'active', origin: 'https://example.com' }).success, true);
  assert.equal(siteSchema.safeParse({ ...site, enabled: true }).success, false);
});

test('branding rejects unknown, invalid, oversized and unsafe values', () => {
  assert.equal(brandingSchema.safeParse({ siteName: 'T-auto', logoUrl: 'https://example.com/logo.png', phoneRaw: '+82 123-456' }).success, true);
  for (const branding of [{ secret: 'private' }, { siteName: 3 }, { tagline: 'x'.repeat(251) }, { logoUrl: 'javascript:alert(1)' }, { facebookUrl: 'https://user:pass@example.com' }, { primaryColor: 'red' }, { phoneRaw: '123;ext=4' }]) {
    assert.equal(brandingSchema.safeParse(branding).success, false);
  }
  assert.deepEqual(publicBranding({ siteName: 'T-auto', secret: 'private', logoUrl: 'javascript:alert(1)', phoneRaw: 42 }), { siteName: 'T-auto' });
});

test('origins must be canonical HTTP origins without paths or credentials', () => {
  assert.equal(canonicalOrigin('https://partner.example'), 'https://partner.example');
  for (const value of [undefined, 'null', 'https://partner.example/', 'https://partner.example.evil/path', 'https://user@partner.example', 'https://*.example', 'HTTP://example.com']) {
    assert.equal(canonicalOrigin(value), null);
  }
});

test('missing Origin is rejected and branding is not cacheable', async () => {
  const headers: Record<string, string> = {};
  let status = 0;
  let body: any;
  const req = { get: () => undefined } as any;
  const res = { vary: (value: string) => { headers.vary = value; }, setHeader: (key: string, value: string) => { headers[key] = value; }, status: (value: number) => { status = value; return res; }, json: (value: any) => { body = value; return res; } } as any;
  await requirePublicSite(req, res, () => assert.fail('must not continue'));
  assert.equal(status, 403);
  assert.equal(body.error, 'unknown_origin');
  assert.equal(headers.vary, 'Origin');
  assert.equal(headers['Cache-Control'], 'no-store');
});

test('preview bearer credentials cannot write to the anonymous legacy endpoint', () => {
  let status = 0;
  const token = jwt.sign({ scope: 'white-label-preview' }, 'test');
  const req = { get: () => `Bearer ${token}` } as any;
  const res = { status: (value: number) => { status = value; return res; }, json: () => res } as any;
  rejectPreviewCredentials(req, res, () => assert.fail('must not continue'));
  assert.equal(status, 403);
});

test('vehicle-requests origin guard allows VT AUTO legacy origins and blocks partner origins', () => {
  assert.equal(isAllowedLegacyRequestOrigin('https://vtautocustomer.vercel.app'), true);
  assert.equal(isAllowedLegacyRequestOrigin('https://admin-vtauto.vercel.app'), true);
  assert.equal(isAllowedLegacyRequestOrigin(undefined), true);
  assert.equal(isAllowedLegacyRequestOrigin('https://t-auto.kr'), false);
  assert.equal(isAllowedLegacyRequestOrigin('https://evil.example'), false);

  let status = 0;
  let body: any;
  const req = { get: (name: string) => (name.toLowerCase() === 'origin' ? 'https://t-auto.kr' : undefined) } as any;
  const res = { status: (value: number) => { status = value; return res; }, json: (value: any) => { body = value; return res; } } as any;
  requireLegacyVehicleRequestOrigin(req, res, () => assert.fail('must not continue'));
  assert.equal(status, 403);
  assert.equal(body.error, 'vehicle_requests_origin_forbidden');

  let passed = false;
  const vtReq = { get: (name: string) => (name.toLowerCase() === 'origin' ? 'https://vtautocustomer.vercel.app' : undefined) } as any;
  requireLegacyVehicleRequestOrigin(vtReq, res, () => { passed = true; });
  assert.equal(passed, true);
});
