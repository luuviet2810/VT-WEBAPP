/** Local integration fixture: real Chromium extension, mocked admin + Facebook pages; never posts. */
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const profile = await mkdtemp(resolve(tmpdir(), 'vtauto-chrome-'))
const extension = resolve('extensions/vtauto-facebook')
const context = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.CHROME_EXECUTABLE_PATH || undefined,
  channel: process.env.CHROME_EXECUTABLE_PATH ? undefined : 'chromium',
  headless: true,
  ignoreDefaultArgs: ['--disable-extensions'],
  args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension, '--no-sandbox'],
})
try {
  const adminUrl = 'http://localhost:5173/'
  const facebookUrl = 'https://www.facebook.com/'
  const adminHtml = '<!doctype html><title>Mock admin</title><button id="start">Start</button>'
  const fbHtml = `<!doctype html><title>Mock Facebook</title><article><button id="decoy" role="button">Việt ơi, bạn đang nghĩ gì thế?</button></article><div><button id="launch" role="button"><span>Việt ơi, bạn đang nghĩ gì thế?</span></button></div>
    <div id="dialog" role="dialog" aria-label="Tạo bài viết" hidden>
      <h2>Tạo bài viết</h2><div contenteditable="true" role="textbox" id="editor"></div>
      <button id="photoButton"><svg aria-label="Ảnh / video"></svg></button>
      <button id="publish">Đăng</button><output id="result"></output>
    </div>
    <script>
      launch.onclick=()=>{dialog.hidden=false};
      decoy.onclick=()=>{document.body.dataset.wrongClicked="yes"};
      photoButton.onclick=()=>{ const input=document.createElement('input'); input.type='file'; input.accept='image/*,video/*'; input.multiple=true; input.hidden=true; input.id='photos'; input.onchange=()=>{result.textContent=[...input.files].map(f=>f.name).join(',')}; document.body.append(input); };
      editor.addEventListener('paste', e=>{ if(!result.textContent) throw Error('Photo must be first'); e.preventDefault(); editor.textContent=e.clipboardData.getData('text/plain'); });
      editor.style.whiteSpace='pre-wrap';
      publish.onclick=()=>{document.body.dataset.published='yes'};
    </script>`
  await context.route('http://localhost:5173/**', route => route.fulfill({ contentType: 'text/html', body: adminHtml }))
  await context.route('https://www.facebook.com/**', route => route.fulfill({ contentType: 'text/html', body: fbHtml }))
  const admin = context.pages()[0]
  await admin.goto(adminUrl)
  // Mock protocol only; all transfers and browser automation are the real extension.
  await admin.evaluate(() => {
    window.bridge = (command, payload = {}) => new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID()
      const timeout = setTimeout(() => { window.removeEventListener('message', listener); reject(new Error('No extension response: ' + command)) }, 10000)
      function listener(e) {
        if (e.data?.type !== 'vtauto-facebook-response-v1' || e.data.requestId !== requestId) return
        clearTimeout(timeout); window.removeEventListener('message', listener); resolve(e.data)
      }
      window.addEventListener('message', listener)
      window.postMessage({ type: 'vtauto-facebook-request-v1', requestId, command, payload }, location.origin)
    })
  })
  const call = (command, payload) => admin.evaluate(([c,p]) => window.bridge(c,p), [command,payload])
  assert.equal((await call('ping', {})).version, '1.0.2')
  const text = '🚘 HYUNDAI AVANTE — 2013\n\nGiá: 5.990.000 ₩'
  const { jobId } = await call('begin', { text, count: 2 })
  assert.ok(jobId)
  assert.equal((await call('open', { jobId })).ok, false, 'must reject missing photo')
  const jpg = Buffer.from([255,216,255,217]).toString('base64')
  assert.equal((await call('photo', { jobId, index: 1, name: '02.jpg', base64: jpg })).ok, false, 'must reject out-of-order photo')
  assert.equal((await call('photo', { jobId, index: 0, name: '01.jpg', base64: jpg })).ok, true)
  assert.equal((await call('photo', { jobId, index: 1, name: '02.jpg', base64: jpg })).ok, true)
  const created = context.waitForEvent('page')
  assert.equal((await call('open', { jobId })).ok, true)
  const fb = await created
  await fb.waitForURL(facebookUrl)
  await fb.waitForFunction(() => document.querySelector('#result')?.textContent === '01.jpg,02.jpg', null, { timeout: 20000 })
  await fb.waitForFunction(() => document.querySelector('#editor')?.innerText.includes('Giá:'), null, { timeout: 15000 })
  assert.equal(await fb.locator('#editor').innerText(), text)
  assert.equal(await fb.locator('body').getAttribute('data-published'), null)
  assert.equal(await fb.locator('body').getAttribute('data-wrong-clicked'), null)
  assert.equal((await call('open', { jobId })).ok, false, 'must reject duplicate open')
  const unrelated = await context.newPage()
  await unrelated.goto(facebookUrl)
  await unrelated.waitForTimeout(800)
  assert.equal(await unrelated.locator('#vtauto-facebook-assistant').count(), 0)
  assert.equal(await unrelated.locator('#editor').innerText(), '')
  await fb.reload()
  await fb.waitForTimeout(1000)
  assert.equal(await fb.locator('#result').textContent(), '', 'must not reattach after reload')
  console.log('PASS: Chrome MV3 bridge, ordering, two images and text in composer, no publishing, tab isolation, duplicate guards.')
} finally {
  await context.close()
  await rm(profile, { recursive: true, force: true })
}
