import type { PublicVehicle, PublicVehicleImage } from '../public/publicApi'

export const FACEBOOK_REQUEST_GUIDE_PATH = '/facebook-post-assets/request-guide.webp'

/** The guide belongs to the post only, never the vehicle's website gallery. */
export function facebookPostPhotoUrls(images: Pick<PublicVehicleImage, 'url' | 'sortOrder'>[]): string[] {
  if (images.length < 1) throw new Error('Không có ảnh xe để đăng.')
  if (images.length >= 100) throw new Error('Tối đa 99 ảnh xe và 1 ảnh hướng dẫn tìm xe trong một bài đăng.')
  return [...images].sort((a, b) => a.sortOrder - b.sortOrder).map(image => image.url).concat(FACEBOOK_REQUEST_GUIDE_PATH)
}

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
  requestUrl: string
}

export function buildFacebookPost(v: PublicVehicle, details: FacebookPostDetails): string {
  if (!v.isPublic || v.isComingSoon) throw new Error('Chỉ tạo bài cho xe đang hiển thị.')
  const clean = (value?: string | null) => value?.trim().replace(/\s+/g, ' ') || ''
  const model = clean(v.model)
  const brand = clean(v.brand)
  const name = brand && !model.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${model}` : model
  const fuel = clean(details.fuel)
  const fuelText = /^(Xăng|Dầu|Ga)$/i.test(fuel) ? `Máy ${fuel.toLowerCase()}` : fuel
  const specs = [fuelText, clean(details.mileage)].filter(Boolean)
  const lines = [
    `🚘 ${name.toUpperCase()}${v.year ? ` — ${v.year}` : ''}`,
    `💰 Giá xe: ${details.price}`,
    ...(specs.length ? [`⛽ ${specs.join(' | ')}`] : []),
  ]
  const options = [...new Set(details.options.map(clean).filter(Boolean))]
  if (options.length) lines.push('', '⭐ Option:', ...options.map(option => `• ${option}`))
  lines.push('', '✅ Trả góp 100% cho cả D2, D10', '✅ Giao xe trong ngày', '✅ Sang tên vắng mặt')
  const siteName = clean(details.siteName) || 'VT AUTO'
  lines.push('', clean(details.phone) ? `📞 ${siteName}: ${clean(details.phone)}` : `📍 ${siteName}`)
  const office = (value?: string) => clean(value).replace(/^(?:CS\s*[12]\s*:\s*)+/i, '')
  if (office(details.address1)) lines.push(`📍 CS1: ${office(details.address1)}`)
  if (office(details.address2)) lines.push(`📍 CS2: ${office(details.address2)}`)
  lines.push('', '📸 Xem chi tiết và ảnh xe:', details.url)
  lines.push('', 'Mọi người cần tìm xe gì hãy điền vào link này nhé!', details.requestUrl)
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


