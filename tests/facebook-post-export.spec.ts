import { test, expect } from '@playwright/test'
import { buildFacebookPost, fetchFacebookImage, facebookPostPhotoUrls, FACEBOOK_REQUEST_GUIDE_PATH } from '../src/utils/facebookPost'
import { encodeFacebookPhoto } from '../src/utils/facebookAssistant'
import type { PublicVehicle } from '../src/public/publicApi'

const vehicle: PublicVehicle = {
  id: 'test', brand: 'Hyundai', model: 'Avante', year: 2013, isPublic: true,
  mileage: '15', sellPrice: 5990000, updatedAt: '2026-12-27',
}
const details = {
  price: '5.990.000 ₩', fuel: 'Xăng', mileage: '15 vạn km',
  options: ['Camera lùi', 'Bluetooth'], siteName: 'VT AUTO',
  phone: '010-1234-5678', url: 'https://example.com/xe/test', requestUrl: 'https://example.com/tim-xe',
}

test('Facebook post uses public facts and avoids inventing trim or options', () => {
  const text = buildFacebookPost(vehicle, details)
  expect(text).toContain('HYUNDAI AVANTE — 2013')
  expect(text).toContain('5.990.000 ₩')
  expect(text).toContain('15 vạn km')
  expect(text).toContain('Camera lùi')
  expect(text).not.toContain('Bảo hành')
  expect(buildFacebookPost(vehicle, { ...details, options: [], price: 'Liên hệ' })).not.toContain('⭐ Option:')
  expect(() => buildFacebookPost({ ...vehicle, isPublic: false }, details)).toThrow()
  expect(() => buildFacebookPost({ ...vehicle, isComingSoon: true }, details)).toThrow()
})

test('image transport preserves binary data exactly', () => {
  const source = Uint8Array.from({ length: 25000 }, (_, i) => i % 256)
  expect(Uint8Array.from(atob(encodeFacebookPhoto(source)), c => c.charCodeAt(0))).toEqual(source)
})


test('photo fetching does not require AbortSignal.timeout and preserves supported files', async () => {
  const jpg = Uint8Array.from([255, 216, 255, 217])
  const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])
  for (const [bytes, extension] of [[jpg, 'jpg'], [png, 'png']] as const) {
    const url = 'data:application/octet-stream;base64,' + btoa(String.fromCharCode(...bytes))
    const photo = await fetchFacebookImage(url)
    expect(photo.extension).toBe(extension)
    expect(photo.bytes).toEqual(bytes)
  }
  await expect(fetchFacebookImage('data:text/plain,not-an-image')).rejects.toThrow()
})


test('VT AUTO content lists options individually, omits color and links to the request page', () => {
  const text = buildFacebookPost({ ...vehicle, year: 2014, color: 'Bạc' }, {
    ...details, fuel: 'Dầu', mileage: '17 vạn km', price: '4.500.000 ₩',
    options: ['Smart Key', 'Camera lùi', 'Camera lùi'],
    address1: 'CS1: CS1: 대전광역시 유성구 유성대로 510, 339호',
    address2: 'CS2: 경기 수원시 권선구 세화로 49, 8호',
    url: 'https://dxehan.click/Avante.1029',
    requestUrl: 'https://dxehan.click/tim-xe',
  })
  expect(text.split('\r\n')).toEqual([
    '🚘 HYUNDAI AVANTE — 2014',
    '💰 Giá xe: 4.500.000 ₩',
    '⛽ Máy dầu | 17 vạn km',
    '',
    '⭐ Option:', '• Smart Key', '• Camera lùi',
    '',
    '✅ Trả góp 100% cho cả D2, D10', '✅ Giao xe trong ngày', '✅ Sang tên vắng mặt',
    '',
    '📞 VT AUTO: 010-1234-5678',
    '📍 CS1: 대전광역시 유성구 유성대로 510, 339호',
    '📍 CS2: 경기 수원시 권선구 세화로 49, 8호',
    '',
    '📸 Xem chi tiết và ảnh xe:', 'https://dxehan.click/Avante.1029',
    '',
    'Mọi người cần tìm xe gì hãy điền vào link này nhé!', 'https://dxehan.click/tim-xe',
  ])
})


test('photo export retains sorted vehicle photos and appends exactly one request guide', () => {
  const photos = [{ url: 'b.jpg', sortOrder: 2 }, { url: 'a.jpg', sortOrder: 1 }, { url: 'c.jpg', sortOrder: 3 }]
  expect(facebookPostPhotoUrls(photos)).toEqual(['a.jpg', 'b.jpg', 'c.jpg', FACEBOOK_REQUEST_GUIDE_PATH])
  expect(photos.map(p => p.url)).toEqual(['b.jpg', 'a.jpg', 'c.jpg'])
  expect(facebookPostPhotoUrls(Array.from({ length: 99 }, (_, sortOrder) => ({ url: String(sortOrder), sortOrder })))).toHaveLength(100)
  expect(() => facebookPostPhotoUrls([])).toThrow()
  expect(() => facebookPostPhotoUrls(Array.from({ length: 100 }, (_, sortOrder) => ({ url: String(sortOrder), sortOrder })))).toThrow()
})
