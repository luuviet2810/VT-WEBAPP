import assert from 'node:assert/strict'
import express from 'express'
import jwt from 'jsonwebtoken'
import { aboutPageConfigSchema, sanitizePublicAboutConfig } from '../dist/utils/aboutConfig.js'
import { createWebsiteSettingsHandlers } from '../dist/controllers/websiteSettings.controller.js'
import { requireAdmin } from '../dist/middleware/rbac.middleware.js'
import { config } from '../dist/config/index.js'

const VALID_BASE = {
  enabled: true,
  menuLabel: 'Về VT AUTO',
  seoTitle: 'Về VT AUTO',
  seoDescription: 'Giới thiệu VT AUTO',
  seoImageUrl: '/api/branding-assets/draft/11111111-1111-4111-8111-111111111111.webp',
  heroEnabled: true,
  heroTitle: 'VT AUTO – Đồng hành cùng bạn trên mọi hành trình.',
  heroBody: 'Đoạn giới thiệu.',
  heroImageUrl: 'https://cdn.example.com/hero.webp',
  whyEnabled: true,
  whyTitle: 'Tại sao lựa chọn VT AUTO?',
  whyItems: [
    { id: 'w1', icon: 'car', title: 'Nguồn xe đa dạng', description: 'Nhiều dòng xe', enabled: true },
    { id: 'w2', icon: 'wallet', title: 'Trả góp', description: 'Hỗ trợ hồ sơ', enabled: false },
  ],
  albumEnabled: true,
  albumTitle: 'Hình ảnh thực tế tại VT AUTO',
  albumPhotos: [
    { id: 'a1', url: '/api/branding-assets/draft/22222222-2222-4222-8222-222222222222.webp', caption: 'Văn phòng', category: 'office' },
  ],
  processEnabled: true,
  processTitle: 'Quy trình mua xe',
  processSteps: [{ id: 's1', title: 'Lựa chọn xe', description: 'Bước 1' }],
  officesEnabled: true,
  officesTitle: 'Hệ thống văn phòng',
  officeExtras: [
    { slotIndex: 0, officeName: 'VT AUTO – Daejeon', imageUrl: '', hours: '09:00 - 19:00', mapUrl: 'https://map.naver.com/p/vtauto', enabled: true },
    { slotIndex: 1, officeName: 'VT AUTO – Suwon', imageUrl: '', hours: '', mapUrl: '', enabled: false },
  ],
  policiesEnabled: true,
  policiesTitle: 'Chính sách mua bán và bảo hành',
  policies: [
    { id: 'p1', title: 'Đặt cọc', content: '', enabled: true },
    { id: 'p2', title: 'Bảo hành', content: 'Nội dung nháp', enabled: false },
    { id: 'p3', title: 'Công khai', content: 'Chính sách hợp lệ', enabled: true },
  ],
  ctaEnabled: true,
  ctaTitle: 'Bạn đang tìm một chiếc xe phù hợp tại Hàn Quốc?',
  ctaSubtitle: 'Xem xe hoặc gửi yêu cầu.',
}

// 1. Schema validation & public sanitizer
{
  const ok = aboutPageConfigSchema.safeParse(VALID_BASE)
  assert.equal(ok.success, true)

  const xss = aboutPageConfigSchema.safeParse({
    ...VALID_BASE,
    heroTitle: 'Hi <script>alert(1)</script>',
  })
  assert.equal(xss.success, false)

  const tooManyPhotos = aboutPageConfigSchema.safeParse({
    ...VALID_BASE,
    albumPhotos: Array.from({ length: 21 }, (_, idx) => ({
      id: `p-${idx}`,
      url: `https://cdn.example.com/${idx}.webp`,
      caption: '',
      category: 'lot',
    })),
  })
  assert.equal(tooManyPhotos.success, false)

  const badUrl = aboutPageConfigSchema.safeParse({
    ...VALID_BASE,
    heroImageUrl: 'javascript:alert(1)',
  })
  assert.equal(badUrl.success, false)

  const sanitized = sanitizePublicAboutConfig(VALID_BASE)
  assert.equal(sanitized.whyItems.length, 1)
  assert.equal(sanitized.officeExtras.length, 1)
  assert.equal(sanitized.policies.length, 1)
  assert.equal(sanitized.policies[0].id, 'p3')

  const disabled = sanitizePublicAboutConfig({ ...VALID_BASE, enabled: false })
  assert.equal(disabled.enabled, false)
  assert.equal('policies' in disabled, false)
}

// 2. HTTP RBAC & Controller checks for PUT /api/website-settings/about
{
  const app = express()
  app.use(express.json())

  let savedAbout = VALID_BASE
  const fakeQuery = async (sql, params = []) => {
    if (/UPDATE website_settings/i.test(sql)) {
      savedAbout = JSON.parse(params[0])
      return { rows: [{ about_config: savedAbout }], rowCount: 1 }
    }
    return { rows: [], rowCount: 0 }
  }

  const wsHandlers = createWebsiteSettingsHandlers(fakeQuery)
  const injectUserFromHeader = (req, _res, next) => {
    const auth = req.headers.authorization || ''
    const raw = auth.replace(/^Bearer\s+/i, '')
    if (raw) {
      try {
        req.user = jwt.verify(raw, config.jwt.secret)
      } catch {
        // ignore
      }
    }
    next()
  }

  app.put('/api/website-settings/about', injectUserFromHeader, requireAdmin, wsHandlers.updateWebsiteAboutConfig)

  const server = app.listen(0)
  const addr = server.address()
  const baseUrl = `http://127.0.0.1:${addr.port}`

  const partnerToken = jwt.sign(
    { id: '00000000-0000-4000-8000-000000000002', email: 'partner@tauto.fun', role: 'partner', status: 'approved', disabled: false },
    config.jwt.secret,
    { expiresIn: '1h' },
  )
  const staffToken = jwt.sign(
    { id: '00000000-0000-4000-8000-000000000003', email: 'staff@vtauto.kr', role: 'staff', status: 'approved', disabled: false },
    config.jwt.secret,
    { expiresIn: '1h' },
  )
  const adminToken = jwt.sign(
    { id: '00000000-0000-4000-8000-000000000001', email: 'admin@vtauto.kr', role: 'admin', status: 'approved', disabled: false },
    config.jwt.secret,
    { expiresIn: '1h' },
  )

  try {
    const partnerRes = await fetch(`${baseUrl}/api/website-settings/about`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${partnerToken}` },
      body: JSON.stringify(VALID_BASE),
    })
    assert.equal(partnerRes.status, 403)

    const staffRes = await fetch(`${baseUrl}/api/website-settings/about`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${staffToken}` },
      body: JSON.stringify(VALID_BASE),
    })
    assert.equal(staffRes.status, 403)

    const invalidRes = await fetch(`${baseUrl}/api/website-settings/about`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ ...VALID_BASE, heroBody: '<script>bad()</script>' }),
    })
    assert.equal(invalidRes.status, 400)

    const adminRes = await fetch(`${baseUrl}/api/website-settings/about`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify(VALID_BASE),
    })
    assert.equal(adminRes.status, 200)
    const adminJson = await adminRes.json()
    assert.equal(adminJson.ok, true)
    assert.equal(adminJson.data.about_config.menuLabel, 'Về VT AUTO')
  } finally {
    server.close()
  }
}

console.log('ALL about-config tests passed')
