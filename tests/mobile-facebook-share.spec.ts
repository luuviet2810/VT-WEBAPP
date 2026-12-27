import { test, expect } from '@playwright/test'
import { isAndroidShareDevice, isMobileShareDevice, androidAssistantUrl, mobileFacebookFile, mobileSharePayload, mobileCompatibleShareFiles, mobileDraftExpired } from '../src/utils/mobileFacebookShare'

test('Android selects native sharing, desktop keeps extension', () => {
  expect(isAndroidShareDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 15)' })).toBe(true)
  expect(isAndroidShareDevice({ userAgent: 'Mozilla/5.0', userAgentData: { platform: 'Android' } })).toBe(true)
  expect(isAndroidShareDevice({ userAgent: 'Windows NT 10.0' })).toBe(false)
  expect(isAndroidShareDevice({ userAgent: 'iPhone' })).toBe(false)
})

test('share sends ordered real image files only, without mixed caption payload', () => {
  const bytes = Uint8Array.from([255, 216, 255, 217])
  const files = [mobileFacebookFile({ bytes, extension: 'jpg' }, 0), mobileFacebookFile({ bytes, extension: 'png' }, 1)]
  expect(files.map(f => [f.name, f.type])).toEqual([['01.jpg', 'image/jpeg'], ['02.png', 'image/png']])
  const draft = { text: 'Bài đăng tiếng Việt', files }
  expect(mobileSharePayload(draft, () => true)).toEqual({ files })
  expect(mobileSharePayload(draft, data => !data.text && Boolean(data.files?.length))).toEqual({ files })
  expect(mobileSharePayload(draft, data => Boolean(data.text))).toBeNull()
  expect(mobileSharePayload(draft, data => !data.text)).toEqual({ files })
  expect(mobileSharePayload(draft, () => false)).toBeNull()
  expect(mobileSharePayload(draft)).toBeNull()
  expect(mobileSharePayload({ ...draft, files: [] }, () => true)).toBeNull()
  expect(mobileSharePayload(draft, () => { throw new Error('unsupported') })).toBeNull()
  expect(() => mobileFacebookFile({ bytes, extension: 'webp' }, 0)).toThrow()
})

test('prepared mobile draft expires after five minutes', () => {
  expect(mobileDraftExpired({ preparedAt: 1000 }, 301000)).toBe(false)
  expect(mobileDraftExpired({ preparedAt: 1000 }, 301001)).toBe(true)
})


test('Android compatible payload preserves order, respects count and total byte limits', () => {
  const files = Array.from({ length: 15 }, (_, i) => new File(['1234'], `${i + 1}.jpg`, { type: 'image/jpeg' }))
  expect(mobileCompatibleShareFiles(files)).toEqual(files.slice(0, 10))
  expect(mobileCompatibleShareFiles(files, 10, 12)).toEqual(files.slice(0, 3))
  expect(mobileCompatibleShareFiles(files, 10, 3)).toEqual([])
  expect(files).toHaveLength(15)
})

test('iPhone and iPad use mobile sharing, desktop retains extension', () => {
  expect(isMobileShareDevice({ userAgent: 'iPhone' })).toBe(true)
  expect(isMobileShareDevice({ userAgent: 'iPad' })).toBe(true)
  expect(isMobileShareDevice({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true)
  expect(isMobileShareDevice({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false)
})

test('Android companion intent carries only the public draft and count', () => {
  const draft = { vehicleId: '57837f56-f9fc-4d26-a83a-fc47d6801a7f', text: 'Xe 🚘\nGiá & ảnh #1', files: Array.from({ length: 17 }, () => new File(['x'], 'x.jpg')), vehiclePhotoCount: 16, preparedAt: 1000 }
  const url = androidAssistantUrl(draft)
  expect(url.endsWith('#Intent;scheme=vtauto-assistant;package=kr.vtauto.assistant;end')).toBe(true)
  const params = new URL(url.split('#')[0]).searchParams
  expect(params.get('id')).toBe(draft.vehicleId)
  expect(params.get('text')).toBe(draft.text)
  expect(params.get('count')).toBe('16')
  expect(params.get('guide')).toBe('1')
  expect([...params.keys()]).toEqual(['id', 'text', 'count', 't', 'guide'])
  expect(() => androidAssistantUrl({ ...draft, vehiclePhotoCount: 17 })).toThrow()
  expect(() => androidAssistantUrl({ ...draft, vehicleId: '../private' })).toThrow()
})


test('limited mobile sharing reserves the final guide without reordering the selected vehicle photos', () => {
  const photos = Array.from({ length: 16 }, (_, i) => new File(['1234'], `${i + 1}.jpg`))
  const guide = new File(['1234'], '17.jpg')
  const files = [...photos, guide]
  expect(mobileCompatibleShareFiles(files, 10, 50 * 1024 * 1024, true)).toEqual([...photos.slice(0, 9), guide])
  expect(mobileCompatibleShareFiles(files, 20, 12, true)).toEqual([...photos.slice(0, 2), guide])
  expect(mobileCompatibleShareFiles(files, 1, 12, true)).toEqual([])
  expect(mobileCompatibleShareFiles(files, 10, 4, true)).toEqual([])
  expect(mobileCompatibleShareFiles(files, 20, 100, true)).toEqual(files)
  expect(files).toHaveLength(17)
})
