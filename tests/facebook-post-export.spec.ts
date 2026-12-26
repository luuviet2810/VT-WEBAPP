import { test, expect } from '@playwright/test'
import { buildFacebookPost, createFacebookZip, facebookFilename } from '../src/utils/facebookPost'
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
  expect(facebookFilename(vehicle)).toBe('Facebook-Hyundai-Avante-2013.zip')
})

test('ZIP includes text and ordered photo with valid stored entry headers', async () => {
  const text = new TextEncoder().encode('Tiếng Việt')
  const photo = new Uint8Array([255, 216, 255, 217])
  const blob = createFacebookZip([{ name: 'Noi-dung-Facebook.txt', bytes: text }, { name: '01.jpg', bytes: photo }])
  const data = new Uint8Array(await blob.arrayBuffer())
  const view = new DataView(data.buffer)
  expect(view.getUint32(0, true)).toBe(0x04034b50)
  const firstNameLength = view.getUint16(26, true)
  expect(data.slice(30 + firstNameLength, 30 + firstNameLength + text.length)).toEqual(text)
  const second = 30 + firstNameLength + text.length
  expect(view.getUint32(second, true)).toBe(0x04034b50)
  const secondNameLength = view.getUint16(second + 26, true)
  expect(data.slice(second + 30 + secondNameLength, second + 30 + secondNameLength + photo.length)).toEqual(photo)
  expect(view.getUint32(data.length - 22, true)).toBe(0x06054b50)
  expect(view.getUint16(data.length - 12, true)).toBe(2)
  expect(() => createFacebookZip([{ name: '../outside.txt', bytes: text }])).toThrow()
})
