import { test, expect } from '@playwright/test'
import { buildFacebookPost, fetchFacebookImage } from '../src/utils/facebookPost'
import { encodeFacebookPhoto } from '../src/utils/facebookAssistant'
import type { PublicVehicle } from '../src/public/publicApi'

const vehicle: PublicVehicle = {
  id: 'test', brand: 'Hyundai', model: 'Avante', year: 2013, isPublic: true,
  mileage: '15', sellPrice: 5990000, updatedAt: '2026-12-27',
}
const details = {
  price: '5.990.000 ₩', fuel: 'Xăng', mileage: '15 vạn km',
  options: ['Camera lùi', 'Bluetooth'], siteName: 'VT AUTO',
  phone: '010-1234-5678', url: 'https://example.com/xe/test',
}

test('Facebook post uses public facts and avoids inventing trim or options', () => {
  const text = buildFacebookPost(vehicle, details)
  expect(text).toContain('HYUNDAI AVANTE — 2013')
  expect(text).toContain('5.990.000 ₩')
  expect(text).toContain('15 vạn km')
  expect(text).toContain('Camera lùi')
  expect(text).not.toContain('Bảo hành')
  expect(buildFacebookPost(vehicle, { ...details, options: [], price: 'Liên hệ' })).not.toContain('Tiện nghi')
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
