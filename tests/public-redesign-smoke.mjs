import { chromium, expect } from '@playwright/test'

const now = '2026-12-01T00:00:00Z'
const vehicles = [
  { id: 'fixture-1', brand: 'Hyundai', model: 'Avante', year: 2015, fuelType: 'Dầu', mileage: '18.2', sellPrice: 5400000, updatedAt: now },
  { id: 'fixture-2', brand: 'KIA', model: 'K5', year: 2013, fuelType: 'Xăng', mileage: '15', sellPrice: 5600000, updatedAt: now },
  { id: 'fixture-3', brand: 'Chevrolet', model: 'Cruze', year: 2016, fuelType: 'Xăng', mileage: '12', sellPrice: 3800000, updatedAt: now },
  { id: 'fixture-gas', brand: 'KIA', model: 'K7', year: 2016, fuelType: 'lpg', mileage: '14', sellPrice: 6000000, updatedAt: now },
  { id: 'fixture-hybrid', brand: 'KIA', model: 'K5 Hybrid', year: 2017, fuelType: 'hybrid', mileage: '10', sellPrice: 6500000, updatedAt: now },
  { id: 'fixture-upcoming', brand: 'KIA', model: 'K5', year: 2013, isComingSoon: true, updatedAt: now },
]
const photoSizes = [[800,600], [800,800], [600,900]]
const images = vehicles.slice(0,3).map((v,i) => {
  const [w,h] = photoSizes[i]
  const url = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#b2c1d4"/></svg>`)
  return { id: String(i), vehicleId: v.id, sortOrder: 0, url, thumbnail: url }
})
const browser = await chromium.launch()
try {
  for (const width of [1440,1024,768,640,320,360,390,402,412,430,440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 600 })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', async route => {
      const req = route.request()
      const u = new URL(req.url())
      if (u.origin === 'http://127.0.0.1:4173') return route.continue()
      if (u.origin !== 'https://example.invalid') return route.abort()
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type' }
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      if (req.method() !== 'GET') throw new Error('Unexpected non-GET API request')
      const body = u.pathname === '/api/public/vehicles' ? vehicles : u.pathname === '/api/public/images' ? images : u.pathname === '/api/public/settings' ? { phoneDisplay: '010-0000-0000', phoneRaw: '+821000000000', address1: 'Fixture office', carRequestEnabled: false } : []
      return route.fulfill({ status: 200, headers, json: body })
    })
    await page.goto('http://127.0.0.1:4173/?mode=public')
    await expect(page.getByRole('heading', { name: 'Danh sách xe', exact: true })).toBeVisible()
    await expect(page.getByText(/Kiểm tra trả góp/i)).toHaveCount(0)
    const cards = page.locator('#available-vehicles .grid.grid-cols-3 > a')
    await expect(cards).toHaveCount(5)
    await expect(page.locator('#upcoming-vehicles a')).toHaveCount(1)
    const grid = page.locator('#available-vehicles .grid.grid-cols-3')
    const columns = await grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)
    if (columns !== (width >= 1024 ? 4 : 3)) throw new Error('Unexpected grid columns at ' + width)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
    if (overflow) throw new Error('Horizontal overflow at ' + width)
    const slides = page.locator('button[aria-label^="Slide "]')
    await expect(slides).toHaveCount(3)
    const activeSlide = page.locator('button[aria-label^="Slide "][aria-current="true"]')
    if (width === 1440) {
      const first = await activeSlide.getAttribute('aria-label')
      await expect(activeSlide).not.toHaveAttribute('aria-label', first, { timeout: 6500 })
      await page.getByRole('button', { name: 'Tạm dừng slideshow' }).click()
      const stopped = await activeSlide.getAttribute('aria-label')
      await page.waitForTimeout(4500)
      await expect(activeSlide).toHaveAttribute('aria-label', stopped)
      await page.getByRole('button', { name: 'Xe tiếp theo' }).click()
      await expect(activeSlide).not.toHaveAttribute('aria-label', stopped)
    } else {
      await page.getByRole('button', { name: 'Tạm dừng slideshow' }).click()
    }
    const banner = page.getByTestId('public-banner')
    const bannerBox = await banner.boundingBox()
    const slideFrames = await page.getByTestId('banner-slide').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { w:r.width,h:r.height } }))
    if (!bannerBox || bannerBox.height > (width < 768 ? 350 : 390)) throw new Error('Banner too tall at ' + width)
    if (slideFrames.some(r => Math.abs(r.h - slideFrames[0].h) > 1 || Math.abs(r.w - slideFrames[0].w) > 1)) throw new Error('Inconsistent banner size at ' + width)
    const neighbors = page.locator('[data-testid="banner-neighbor"]:visible')
    await expect(neighbors).toHaveCount(width >= 768 ? 2 : 0)
    if (width >= 768) {
      const before = await activeSlide.getAttribute('aria-label')
      await neighbors.last().click()
      await expect(activeSlide).not.toHaveAttribute('aria-label', before)
    }
    const metadata = await page.getByTestId('banner-metadata').evaluateAll(els => els.map(e => ({ width: e.clientWidth, content: e.scrollWidth })))
    if (metadata.some(m => m.content > m.width + 1)) throw new Error('Banner metadata overflow at ' + width)
    const fits = await page.getByTestId('banner-photo').evaluateAll(els => els.map(el => getComputedStyle(el).objectFit))
    if (fits.length !== 3 || fits.some(f => f !== 'contain')) throw new Error('Banner must preserve source image aspect ratio')
    const search = page.locator('input[placeholder="Tìm tên xe, hãng xe, dòng xe..."]:visible')
    await expect(search).toHaveCount(1)
    if (width < 768) {
      const menu = page.getByRole('button', { name: 'Mở menu', exact: true })
      await menu.click()
      await expect(page.getByRole('navigation', { name: 'Menu mobile' })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Menu mobile' }).getByText('Kiểm tra trả góp')).toHaveCount(0)
      await page.getByRole('button', { name: 'Đóng menu', exact: true }).click()
      await expect(page.getByRole('navigation', { name: 'Menu mobile' })).toHaveCount(0)
      const mobileSearch = page.getByRole('search')
      await expect(mobileSearch).toBeVisible()
    }
    await search.fill('Avante')
    await expect(cards).toHaveCount(1)
    await search.fill('')
    await expect(cards).toHaveCount(5)
    const quick = page.getByRole('group', { name: 'Lọc nhanh theo nhiên liệu' })
    const all = quick.getByRole('button', { name: 'Tất cả', exact: true })
    const quickRects = await quick.getByRole('button').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { y: r.y, h: r.height, right: r.right, left: r.left } }))
    if (quickRects.some(r => r.h < 44 || Math.abs(r.y - quickRects[0].y) > 1 || r.left < 0 || r.right > width)) throw new Error('Quick filters not on one accessible row at ' + width)
    const cardOverflow = await cards.evaluateAll(els => els.some(e => e.scrollWidth > e.clientWidth + 1))
    if (cardOverflow) throw new Error('Card content overflow at ' + width)
    if (width < 600) {
      const inputSize = await search.evaluate(el => parseFloat(getComputedStyle(el).fontSize))
      if (inputSize < 16) throw new Error('Mobile search input font smaller than 16px')
    }
    await expect(all).toHaveAttribute('aria-pressed', 'true')
    await quick.getByRole('button', { name: 'Xe xăng', exact: true }).click()
    await expect(cards).toHaveCount(2)
    await quick.getByRole('button', { name: 'Xe ga', exact: true }).click()
    await expect(cards).toHaveCount(1)
    await expect(cards.first()).toContainText('K7')
    await quick.getByRole('button', { name: 'Xe dầu', exact: true }).click()
    await expect(cards).toHaveCount(1)
    await expect(cards.first()).toContainText('Avante')
    await search.fill('Cruze')
    await expect(cards).toHaveCount(0)
    await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click()
    await expect(all).toHaveAttribute('aria-pressed', 'true')
    await expect(search).toHaveValue('')
    await expect(cards).toHaveCount(5)
    await quick.getByRole('button', { name: 'Xe xăng', exact: true }).click()
    await all.click()
    await expect(cards).toHaveCount(5)
    await expect(page.locator('#upcoming-vehicles a')).toHaveCount(1)
    const footerTabs = page.locator('#vt-footer button[aria-controls="vt-footer-panel"]')
    await expect(footerTabs).toHaveCount(3)
    const tabRects = await footerTabs.evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { x:r.x,y:r.y,right:r.right,h:r.height } }))
    if (tabRects.some(r => r.x < 0 || r.right > width || r.h < 44 || Math.abs(r.y - tabRects[0].y) > 1)) throw new Error('Footer tabs overflow at ' + width)
    const faq = page.getByRole('button', { name: 'Câu hỏi thường gặp' })
    if (width >= 600) await faq.hover()
    else await faq.tap()
    await expect(page.getByRole('heading', { name: 'Xem thông tin xe ở đâu?' })).toBeVisible()
    await expect(page.getByText(/Kiểm tra trả góp/i)).toHaveCount(0)
    const rules = page.getByRole('button', { name: 'Quy định chung' })
    if (width >= 600) await rules.hover()
    else await rules.tap()
    await expect(page.getByRole('heading', { name: 'Quy định chung', exact: true })).toBeVisible()
    if (errors.length) throw new Error(errors.join('\n'))
    console.log('PASS viewport ' + width)
    await context.close()
  }
} finally {
  await browser.close()
}
