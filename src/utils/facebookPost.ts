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
  if (!v.isPublic || v.isComingSoon) throw new Error('Chỉ tạo bài cho xe đang hiển thị.')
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

export async function fetchFacebookImage(url: string): Promise<{ bytes: Uint8Array; extension: string }> {
  // Some Android browser versions have AbortController but not AbortSignal.timeout.
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30000)
  let bytes: Uint8Array<ArrayBuffer>
  try {
    const response = await fetch(url, { credentials: 'omit', signal: controller.signal })
    if (!response.ok) throw new Error('Không tải được ảnh website.')
    bytes = new Uint8Array(await response.arrayBuffer())
  } finally {
    clearTimeout(timeout)
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { bytes, extension: 'jpg' }
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) return { bytes, extension: 'png' }
  if (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') {
    // Chuyển WebP thành JPEG để thuận tiện đăng; không thay đổi kích thước hay nội dung.
    const blob = new Blob([bytes.buffer], { type: 'image/webp' })
    let bitmap: ImageBitmap | undefined
    let objectUrl: string | undefined
    try {
      // Older Android browsers may not implement createImageBitmap or WebP decode there.
      if (typeof createImageBitmap === 'function') {
        try { bitmap = await createImageBitmap(blob) } catch { /* use HTML image decode below */ }
      }
      let source: ImageBitmap | HTMLImageElement
      let width: number
      let height: number
      if (bitmap) {
        source = bitmap
        width = bitmap.width
        height = bitmap.height
      } else {
        objectUrl = URL.createObjectURL(blob)
        const image = new Image()
        await new Promise<void>((resolve, reject) => {
          image.onload = () => resolve()
          image.onerror = () => reject(new Error('Không thể đọc ảnh WebP.'))
          image.src = objectUrl!
        })
        source = image
        width = image.naturalWidth
        height = image.naturalHeight
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Không thể chuyển ảnh WebP.')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(source, 0, 0)
      const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95))
      if (!jpeg) throw new Error('Không thể chuyển ảnh WebP.')
      return { bytes: new Uint8Array(await jpeg.arrayBuffer()), extension: 'jpg' }
    } finally {
      bitmap?.close()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }
  throw new Error('Ảnh website không đúng định dạng JPEG, PNG hoặc WebP.')
}


