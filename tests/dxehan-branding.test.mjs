import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SITE_CONFIG } from '../src/public/contactConfig.ts'
import { normalizeAboutConfig, buildPrimaryDefaultAboutConfig, buildPartnerDefaultAboutConfig } from '../src/public/aboutConfig.ts'
import { buildFacebookPost } from '../src/utils/facebookPost.ts'

test('DXEHAN is the primary brand and the default About page retains its office identities', () => {
  assert.equal(SITE_CONFIG.name, 'DXEHAN')
  assert.match(SITE_CONFIG.copyright, /DXEHAN/)
  const about = normalizeAboutConfig({})
  assert.equal(about.menuLabel, 'Về DXEHAN')
  assert.deepEqual(about.officeExtras.map(o => o.officeName), ['DXEHAN – Daejeon', 'DXEHAN – Suwon'])
  assert.doesNotMatch(JSON.stringify(about), /VT AUTO/)
})

test('configured primary and partner brands remain independent', () => {
  const primary = normalizeAboutConfig({ ctaSubtitle: 'Nội dung riêng' }, undefined, buildPrimaryDefaultAboutConfig('Example'))
  assert.equal(primary.menuLabel, 'Về Example')
  assert.equal(primary.ctaSubtitle, 'Nội dung riêng')
  const partner = normalizeAboutConfig({}, undefined, buildPartnerDefaultAboutConfig('T-AUTO'))
  assert.equal(partner.menuLabel, 'Về T-AUTO')
  assert.doesNotMatch(JSON.stringify(partner), /DXEHAN|VT AUTO/)
})

test('Facebook caption follows the configured brand or falls back to DXEHAN', () => {
  const car = { isPublic: true, model: 'Avante', brand: 'Hyundai', year: 2023 }
  const details = { price: '5.000.000 ₩', options: ['Camera lùi'], siteName: '', url: 'https://dxehan.click/Avante.0404', requestUrl: 'https://dxehan.click/tim-xe' }
  assert.match(buildFacebookPost(car, details), /DXEHAN/)
  assert.doesNotMatch(buildFacebookPost(car, details), /VT AUTO/)
  const post = buildFacebookPost(car, { ...details, siteName: 'T-AUTO' })
  assert.match(post, /📍 T-AUTO/)
  assert.doesNotMatch(post, /📍 DXEHAN/)
})

import fs from 'node:fs'

test('DXEHAN web manifests and bundled branding assets are present', () => {
  for (const file of ['manifest.json', 'manifest.webmanifest']) {
    assert.equal(JSON.parse(fs.readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8')).short_name, 'DXEHAN')
  }
  for (const file of ['dxehan-logo.png', 'dxehan-icon.png', 'dxehan-og.png', ...[2, 3, 4, 5].map(n => `dxehan-banner-${n}.webp`)]) {
    assert.ok(fs.statSync(new URL(`../public/branding/${file}`, import.meta.url)).size > 1000, file)
  }
})

import { DEFAULT_SITE_SETTINGS } from '../src/public/contactConfig.ts'
import { buildPrimarySiteSettingsPatch, verifyPrimarySocialSave } from '../src/services/primarySiteSettingsPatch.ts'

test('TikTok is opt-in; clearing link also clears handle and stale unrelated updates cannot restore it', () => {
  assert.equal(DEFAULT_SITE_SETTINGS.tiktokUrl, '')
  assert.equal(DEFAULT_SITE_SETTINGS.tiktokDisplay, '')
  const stale = { site_name: 'DXEHAN', logo_url: 'logo.png', tiktok_url: 'https://www.tiktok.com/@old', tiktok_display: '@old' }
  assert.deepEqual(buildPrimarySiteSettingsPatch({ logoUrl: 'logo.png' }, stale), { logo_url: 'logo.png' })
  const clear = buildPrimarySiteSettingsPatch({ tiktokUrl: '' }, { ...stale, tiktok_url: '' })
  assert.deepEqual(clear, { tiktok_url: '', tiktok_display: '' })
  assert.throws(() => verifyPrimarySocialSave(clear, stale))
  assert.doesNotThrow(() => verifyPrimarySocialSave(clear, clear))
  const next = buildPrimarySiteSettingsPatch({ tiktokUrl: 'https://www.tiktok.com/@new', tiktokDisplay: '@new' }, { ...stale, tiktok_url: 'https://www.tiktok.com/@new', tiktok_display: '@new' })
  assert.deepEqual(next, { tiktok_url: 'https://www.tiktok.com/@new', tiktok_display: '@new' })
})
