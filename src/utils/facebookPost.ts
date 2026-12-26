import type { PublicVehicle } from '../public/publicApi'

export interface FacebookPostDetails {
  price: string
  fuel?: string | null
  mileage?: string | null
  options: string[]
  siteName: string
  phone?: string
  address1?: string
  address2?: string
  url: string
}

export function buildFacebookPost(v: PublicVehicle, details: FacebookPostDetails): string {
  if (!v.isPublic || v.isComingSoon) throw new Error('Chỉ tải bài cho xe đang hiển thị.')
  const clean = (value?: string | null) => value?.trim().replace(/\s+/g, ' ') || ''
  const model = clean(v.model)
  const brand = clean(v.brand)
  const name = brand && !model.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${model}` : model
  const lines = [
    `🚘 ${name.toUpperCase()}${v.year ? ` — ${v.year}` : ''}`,
    '',
    `💰 Giá xe: ${details.price}`,
    ...(details.fuel ? [`• Nhiên liệu: ${clean(details.fuel)}`] : []),
    ...(details.mileage ? [`• Đã chạy: ${clean(details.mileage)}`] : []),
    ...(v.color ? [`• Màu xe: ${clean(v.color)}`] : []),
  ]
  const options = [...new Set(details.options.map(clean).filter(Boolean))]
  if (options.length) lines.push('', '⭐ Tiện nghi nổi bật:', ...options.map(option => `• ${option}`))
  lines.push('', 'Nhắn tin để được tư vấn và xem xe.', '', `📍 ${clean(details.siteName) || 'VT AUTO'}`)
  if (clean(details.phone)) lines.push(`📞 Liên hệ: ${clean(details.phone)}`)
  if (clean(details.address1)) lines.push(`• CS1: ${clean(details.address1)}`)
  if (clean(details.address2)) lines.push(`• CS2: ${clean(details.address2)}`)
  lines.push('', `🔗 Xem chi tiết và ảnh xe: ${details.url}`)
  return lines.join('\r\n')
}

export interface ZipEntry { name: string; bytes: Uint8Array }
const encoder = new TextEncoder()
const MAX_BYTES = 250 * 1024 * 1024
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let bit = 0; bit < 8; bit++) i = (i & 1) ? (0xedb88320 ^ (i >>> 1)) : i >>> 1
  return i >>> 0
})

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** ZIP store: ảnh JPEG/PNG đã được nén, không cần thêm thư viện hay nén lại. */
export function createFacebookZip(entries: ZipEntry[]): Blob {
  if (!entries.length || entries.length > 65535) throw new Error('Số lượng tệp không hợp lệ.')
  const files = entries.map(entry => {
    if (!/^[a-zA-Z0-9._-]+$/.test(entry.name)) throw new Error('Tên tệp không hợp lệ.')
    return { ...entry, filename: encoder.encode(entry.name), crc: crc32(entry.bytes) }
  })
  const size = files.reduce((sum, entry) => sum + entry.bytes.length + 76 + 2 * entry.filename.length, 22)
  if (size > MAX_BYTES) throw new Error('Gói ảnh vượt quá 250 MB.')
  const output = new Uint8Array(size)
  const view = new DataView(output.buffer)
  const u16 = (offset: number, value: number) => view.setUint16(offset, value, true)
  const u32 = (offset: number, value: number) => view.setUint32(offset, value, true)
  let offset = 0
  const offsets: number[] = []
  for (const entry of files) {
    offsets.push(offset)
    u32(offset, 0x04034b50)
    u16(offset + 4, 20)
    u16(offset + 6, 0x0800)
    u16(offset + 12, 0x21)
    u32(offset + 14, entry.crc)
    u32(offset + 18, entry.bytes.length)
    u32(offset + 22, entry.bytes.length)
    u16(offset + 26, entry.filename.length)
    output.set(entry.filename, offset + 30)
    output.set(entry.bytes, offset + 30 + entry.filename.length)
    offset += 30 + entry.filename.length + entry.bytes.length
  }
  const centralOffset = offset
  files.forEach((entry, index) => {
    u32(offset, 0x02014b50)
    u16(offset + 4, 20)
    u16(offset + 6, 20)
    u16(offset + 8, 0x0800)
    u16(offset + 14, 0x21)
    u32(offset + 16, entry.crc)
    u32(offset + 20, entry.bytes.length)
    u32(offset + 24, entry.bytes.length)
    u16(offset + 28, entry.filename.length)
    u32(offset + 42, offsets[index])
    output.set(entry.filename, offset + 46)
    offset += 46 + entry.filename.length
  })
  u32(offset, 0x06054b50)
  u16(offset + 8, files.length)
  u16(offset + 10, files.length)
  u32(offset + 12, offset - centralOffset)
  u32(offset + 16, centralOffset)
  return new Blob([output.buffer], { type: 'application/zip' })
}

export function facebookFilename(v: PublicVehicle): string {
  const name = [v.brand, v.model, v.year].filter(Boolean).join('-')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100)
  return `Facebook-${name || 'VT-AUTO'}.zip`
}

export async function fetchFacebookImage(url: string): Promise<{ bytes: Uint8Array; extension: string }> {
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error('Không tải được ảnh website.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { bytes, extension: 'jpg' }
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) return { bytes, extension: 'png' }
  if (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') {
    // Chuyển WebP thành JPEG để thuận tiện đăng; không thay đổi kích thước hay nội dung.
    const bitmap = await createImageBitmap(new Blob([bytes.buffer], { type: 'image/webp' }))
    try {
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Không thể chuyển ảnh WebP.')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0)
      const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95))
      if (!jpeg) throw new Error('Không thể chuyển ảnh WebP.')
      return { bytes: new Uint8Array(await jpeg.arrayBuffer()), extension: 'jpg' }
    } finally {
      bitmap.close()
    }
  }
  throw new Error('Ảnh website không đúng định dạng JPEG, PNG hoặc WebP.')
}

export function downloadFacebookZip(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
