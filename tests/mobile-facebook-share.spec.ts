import { test, expect } from '@playwright/test'
import { isAndroidShareDevice, mobileFacebookFile, mobileSharePayload, mobileCompatibleShareFiles, mobileDraftExpired } from '../src/utils/mobileFacebookShare'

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
