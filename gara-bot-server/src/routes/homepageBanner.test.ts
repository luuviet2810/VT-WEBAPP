import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type express from 'express';
import {
  brandingSchema,
  isSafeBannerImageUrl,
  MAX_BANNER_IMAGES,
  publicBranding,
} from '../middleware/white-label.middleware.js';
import { createWebsiteSettingsHandlers } from '../controllers/websiteSettings.controller.js';
import { mergeConcurrentBranding } from '../utils/brandingMerge.js';
import { createRequirePartnerSiteAccess } from './partner.routes.js';

function mockRes() {
  const res: Record<string, unknown> = { statusCode: 200, body: null };
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload: unknown) => {
    res.body = payload;
    return res;
  };
  return res as unknown as express.Response & { statusCode: number; body: Record<string, unknown> };
}

test('brandingSchema validates homepage banner fields and enforces max 10 limit', () => {
  const validUrls = Array.from({ length: 10 }, (_, i) =>
    `https://cdn.example.com/api/branding-assets/site-1/12345678-1234-4234-8234-12345678901${i}.webp`,
  );
  assert.equal(brandingSchema.safeParse({ bannerEnabled: true, bannerImages: validUrls }).success, true);
  assert.equal(
    brandingSchema.safeParse({
      bannerEnabled: false,
      bannerImages: ['/api/branding-assets/draft/12345678-1234-4234-8234-123456789010.png'],
    }).success,
    true,
  );

  // Reject > 10 images
  assert.equal(
    brandingSchema.safeParse({
      bannerEnabled: true,
      bannerImages: [...validUrls, 'https://cdn.example.com/extra.jpg'],
    }).success,
    false,
  );

  // Reject unsafe URLs or wrong types
  for (const bad of [
    { bannerEnabled: 'yes' },
    { bannerImages: 'https://example.com/a.jpg' },
    { bannerImages: ['javascript:alert(1)'] },
    { bannerImages: ['data:image/png;base64,AAA'] },
    { bannerImages: ['https://user:pass@example.com/banner.png'] },
    { bannerImages: ['/api/branding-assets/site-1/../../secret.png'] },
    { bannerImages: [''] },
  ]) {
    assert.equal(brandingSchema.safeParse(bad).success, false);
  }
});

test('publicBranding sanitizes homepage banner fields safely', () => {
  const list11 = Array.from({ length: 11 }, (_, i) => `https://cdn.example.com/b${i}.webp`);
  const res = publicBranding({
    siteName: 'T-AUTO',
    bannerEnabled: true,
    bannerImages: ['javascript:bad()', ...list11],
  });
  assert.equal(res.siteName, 'T-AUTO');
  assert.equal(res.bannerEnabled, true);
  assert.equal(Array.isArray(res.bannerImages), true);
  assert.equal((res.bannerImages as string[]).length, MAX_BANNER_IMAGES);
  assert.equal((res.bannerImages as string[])[0], 'https://cdn.example.com/b0.webp');
  assert.equal(isSafeBannerImageUrl('javascript:alert(1)'), false);
});

test('updateWebsiteSettings validates banner_enabled and banner_images (max 10 + jsonb parameterization)', async () => {
  let capturedSql = '';
  let capturedParams: unknown[] = [];
  const fakeRow = {
    id: 1,
    site_name: 'VT AUTO',
    logo_url: 'https://cdn.example.com/logo.png',
    banner_enabled: true,
    banner_images: ['https://cdn.example.com/b1.jpg', 'https://cdn.example.com/b2.webp'],
  };
  const { updateWebsiteSettings } = createWebsiteSettingsHandlers((async (sql: string, params?: unknown[]) => {
    capturedSql = sql;
    capturedParams = params || [];
    return { rows: [fakeRow] };
  }) as unknown as Parameters<typeof createWebsiteSettingsHandlers>[0]);

  // 11 images rejected before hitting DB
  {
    const res = mockRes();
    await updateWebsiteSettings(
      {
        body: {
          banner_enabled: true,
          banner_images: Array.from({ length: 11 }, (_, i) => `https://cdn.example.com/${i}.png`),
        },
      } as unknown as express.Request,
      res,
    );
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, 'banner_limit_exceeded');
    assert.equal(capturedSql, '');
  }

  // Invalid type rejected
  {
    const res = mockRes();
    await updateWebsiteSettings(
      { body: { banner_enabled: 'true' } } as unknown as express.Request,
      res,
    );
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, 'invalid_banner_enabled');
  }

  // Malicious URL rejected
  {
    const res = mockRes();
    await updateWebsiteSettings(
      { body: { banner_images: ['javascript:alert(1)'] } } as unknown as express.Request,
      res,
    );
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, 'invalid_banner_images');
  }

  // Valid update casts jsonb cleanly and preserves logo_url on response
  {
    const res = mockRes();
    await updateWebsiteSettings(
      {
        body: {
          banner_enabled: true,
          banner_images: ['https://cdn.example.com/b1.jpg', 'https://cdn.example.com/b2.webp'],
        },
      } as unknown as express.Request,
      res,
    );
    assert.equal(res.statusCode, 200);
    assert.match(capturedSql, /banner_images = \$2::jsonb/);
    assert.equal(capturedParams[0], true);
    assert.equal(
      capturedParams[1],
      JSON.stringify(['https://cdn.example.com/b1.jpg', 'https://cdn.example.com/b2.webp']),
    );
    assert.equal((res.body.data as Record<string, unknown>).logo_url, 'https://cdn.example.com/logo.png');
  }
});

test('mergeConcurrentBranding preserves logo fields when saving partner banner and allows partner isolation', async () => {
  const merged = mergeConcurrentBranding({
    currentName: 'T-AUTO',
    currentBranding: {
      siteName: 'T-AUTO',
      logoUrl: 'https://cdn.example.com/tauto-logo.png',
      logoHeight: 54,
      bannerEnabled: false,
      bannerImages: [],
    },
    currentUpdatedAt: '2026-12-19T01:00:00.000Z',
    incomingName: 'T-AUTO',
    incomingBranding: {
      siteName: 'T-AUTO',
      logoUrl: 'https://cdn.example.com/tauto-logo.png',
      logoHeight: 54,
      bannerEnabled: true,
      bannerImages: ['https://cdn.example.com/tauto-banner-1.webp'],
    },
    baseUpdatedAt: '2026-12-19T00:00:00.000Z',
    baseBranding: {
      siteName: 'T-AUTO',
      logoUrl: 'https://cdn.example.com/tauto-logo.png',
      logoHeight: 54,
      bannerEnabled: false,
      bannerImages: [],
    },
    baseName: 'T-AUTO',
    allowedKeys: ['siteName', 'logoUrl', 'logoHeight', 'bannerEnabled', 'bannerImages'],
  });
  assert.equal(merged.ok, true);
  if (merged.ok) {
    assert.equal(merged.mergedBranding.logoUrl, 'https://cdn.example.com/tauto-logo.png');
    assert.equal(merged.mergedBranding.logoHeight, 54);
    assert.equal(merged.mergedBranding.bannerEnabled, true);
    assert.deepEqual(merged.mergedBranding.bannerImages, ['https://cdn.example.com/tauto-banner-1.webp']);
  }

  // Partner A cannot access Partner Site B
  const denied = createRequirePartnerSiteAccess((async () => ({ rows: [] })) as never);
  const res = mockRes();
  let nextCalled = false;
  await denied(
    {
      user: { id: 'partner-a', name: 'Partner A', email: 'a@tauto.fun', role: 'partner', status: 'approved', disabled: false },
      params: { siteId: '99' },
    } as unknown as express.Request,
    res,
    () => { nextCalled = true; },
  );
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});
