import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright'

const origin = 'http://127.0.0.1:4173'
const browser = await chromium.launch({ headless: true })
const user = { id: '00000000-0000-0000-0000-000000000001', name: 'Test Staff', role: 'staff', status: 'approved', email: 'test@example.invalid' }

async function setup(options) {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' })
  await context.addInitScript(() => localStorage.setItem('vtauto_auth_token', 'mock-token'))
  await context.routeWebSocket('**/*', ws => ws.close())
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    if (url.origin === 'https://example.invalid') {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      return route.fulfill({ headers, json: { ok: true, data: url.pathname === '/api/auth/me' ? { user } : [] } })
    }
    return route.fulfill({ status: 204, body: '' })
  })
  const page = await context.newPage()
  await page.goto(origin + '/ho-so')
  await page.getByRole('heading', { name: 'Hồ sơ' }).waitFor()
  return { context, page }
}
async function waitOpen(page, open) {
  await page.waitForFunction(expected => {
    const drawer = document.querySelector('[data-mobile-sidebar]')
    if (!drawer) return false
    const rect = drawer.getBoundingClientRect()
    return drawer.getAttribute('aria-hidden') === String(!expected) &&
      (expected ? Math.abs(rect.left) < 1 : rect.right < 1)
  }, open)
}
async function startTouch(cdp,x,y) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x,y,id: 1 }] })
}
async function moveTouch(cdp,x,y) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{x,y,id:1}] })
  await new Promise(r => setTimeout(r, 32))
}
async function endTouch(cdp, type='touchEnd') {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [] })
}
async function swipe(cdp,x,y,toX,toY) {
  await startTouch(cdp,x,y)
  for(let i=1;i<=8;i++) await moveTouch(cdp,x+(toX-x)*i/8,y+(toY-y)*i/8)
  await endTouch(cdp)
}
try {
  for (const device of [{ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, devices['iPhone 13 Pro']]) {
    const {context,page} = await setup(device)
    const cdp = await context.newCDPSession(page)
    assert.equal(await page.evaluate(() => innerWidth < 768), true, 'Expected a mobile viewport')
    await waitOpen(page,false)
    await page.waitForTimeout(250)
    console.log('Touch target', await page.evaluate(() => ({width:innerWidth, target:document.elementFromPoint(12,220)?.outerHTML.slice(0,160), action:getComputedStyle(document.querySelector('[data-sidebar-main]')).touchAction})))
    await page.evaluate(() => { for(const name of ['touchstart','touchmove','touchcancel','touchend']) document.addEventListener(name,e=>console.log('TOUCH',name,e.cancelable,e.defaultPrevented,e.target.tagName),{passive:true}) })
    page.on('console', msg=>{ if(msg.text().startsWith('TOUCH')) console.log(msg.text()) })
    await startTouch(cdp,12,220)
    await moveTouch(cdp,42,220)
    await moveTouch(cdp,78,220)
    await page.waitForFunction(() => {
      const x = document.querySelector('[data-mobile-sidebar]').getBoundingClientRect().left
      return x > -280 && x < -30
    }, undefined, {timeout:5000})
    await moveTouch(cdp,200,220)
    await endTouch(cdp)
    await waitOpen(page,true)
    await swipe(cdp,230,120,50,120)
    await waitOpen(page,false)
    await swipe(cdp,12,220,20,460)
    await waitOpen(page,false)
    // A right swipe beginning at the center is now intentionally supported.
    const center = Math.floor(device.viewport.width / 2)
    await startTouch(cdp,center,220)
    await moveTouch(cdp,center+24,220)
    await moveTouch(cdp,center+55,220)
    await page.waitForFunction(() => {
      const x = document.querySelector('[data-mobile-sidebar]').getBoundingClientRect().left
      return x > -280 && x < -30
    }, undefined, {timeout:5000})
    await moveTouch(cdp,center+140,220)
    await endTouch(cdp)
    await waitOpen(page,true)
    await swipe(cdp,230,120,50,120)
    await waitOpen(page,false)
    await swipe(cdp,center,220,center-120,220)
    await waitOpen(page,false)
    await swipe(cdp,center,220,center+12,450)
    await waitOpen(page,false)
    // Prove the gesture does not steal input, image, drag-handle or horizontal-scroll interactions.
    await page.evaluate(() => {
      const main = document.querySelector('[data-sidebar-main]')
      const controls = document.createElement('div')
      controls.id = 'gesture-regression-fixture'
      controls.style.cssText = 'position:absolute;left:80px;right:12px;top:180px;display:grid;gap:8px;z-index:2;background:white'
      controls.innerHTML = '<input aria-label="Test editor" style="height:40px"/><div data-no-sidebar-swipe style="height:40px;background:#ddd">Protected area</div><div style="height:40px;overflow-x:auto"><div style="width:800px;height:40px;background:#ddd">Horizontal list</div></div><div style="height:40px;touch-action:none;background:#ddd">Drag handle</div><img alt="Test image" style="height:40px;width:100%;background:#ddd" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"/>'
      main.append(controls)
    })
    for (const y of [200,248,296,344,392]) {
      await swipe(cdp,center,y,center+140,y)
      await page.waitForTimeout(350)
      await waitOpen(page,false)
    }
    await page.locator('#gesture-regression-fixture').evaluate(el=>el.remove())
    await startTouch(cdp,12,220)
    await moveTouch(cdp,85,220)
    await endTouch(cdp,'touchCancel')
    await waitOpen(page,false)
    await page.getByRole('button',{name:'Mở menu'}).click()
    await waitOpen(page,true)
    await page.locator('[data-sidebar-overlay]').click({position:{x:device.viewport.width-5,y:400}})
    await waitOpen(page,false)
    await page.getByRole('button',{name:'Mở menu'}).click()
    await waitOpen(page,true)
    await page.getByRole('button',{name:'Đóng menu'}).click()
    await waitOpen(page,false)
    await page.getByRole('button',{name:'Mở menu'}).click()
    await waitOpen(page,true)
    await page.locator('[data-mobile-sidebar]').getByRole('link',{name:'Danh sách xe'}).click()
    await page.waitForURL('**/xe')
    await waitOpen(page,false)
    assert.equal(await page.locator('[data-mobile-sidebar]').evaluate(el => el.inert),true)
    console.log('PASS mobile touch, cancel, controls and navigation:',device.viewport)
    await context.close()
  }
  const {context,page} = await setup({viewport:{width:1280,height:800},hasTouch:true})
  assert.equal(await page.locator('[data-mobile-sidebar]').isVisible(),false)
  const cdp = await context.newCDPSession(page)
  await swipe(cdp,12,220,220,220)
  assert.equal(await page.locator('[data-mobile-sidebar]').isVisible(),false)
  assert.equal(await page.locator('aside').isVisible(),true)
  console.log('PASS desktop sidebar unchanged')
  await context.close()
} finally { await browser.close() }
