/**
 * Client-side image decoding, HEIC/HEIF conversion, orientation handling,
 * aspect-preserving compression, and 16:9 card thumbnail generation.
 */

const HEIC_MIME_SET = new Set(['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'])
const WEB_IMAGE_MIME_MAP: Record<string, 'png' | 'jpg' | 'webp'> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export interface DecodedBitmapSource {
  width: number
  height: number
  drawToCanvas: (
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ) => void
  release: () => void
}

function getFileExtension(name: string): string {
  const parts = (name || '').trim().split('.')
  return parts.length > 1 ? parts.pop()!.toLowerCase() : ''
}

export function isHeicLikeFile(file: Pick<File, 'name' | 'type'>): boolean {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase()
  if (HEIC_MIME_SET.has(mime)) return true
  const ext = getFileExtension(file.name)
  return ext === 'heic' || ext === 'heif'
}

async function sniffImageMimeFromHeader(file: File): Promise<string> {
  try {
    const slice = await file.slice(0, 16).arrayBuffer()
    const bytes = new Uint8Array(slice)
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg'
    }
    if (
      bytes.length >= 8 &&
      bytes[0] === 137 &&
      bytes[1] === 80 &&
      bytes[2] === 78 &&
      bytes[3] === 71 &&
      bytes[4] === 13 &&
      bytes[5] === 10 &&
      bytes[6] === 26 &&
      bytes[7] === 10
    ) {
      return 'image/png'
    }
    if (bytes.length >= 12) {
      const ascii = String.fromCharCode(...bytes.slice(0, 12))
      if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') {
        return 'image/webp'
      }
      if (ascii.slice(4, 8) === 'ftyp') {
        const brand = ascii.slice(8, 12).toLowerCase()
        if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
          return 'image/heic'
        }
      }
    }
  } catch {
    // Ignore header sniff errors
  }
  return ''
}

export async function detectNormalizedImageMime(file: File): Promise<string> {
  const rawMime = (file.type || '').split(';')[0].trim().toLowerCase()
  if (rawMime === 'image/jpg') return 'image/jpeg'
  if (WEB_IMAGE_MIME_MAP[rawMime] || HEIC_MIME_SET.has(rawMime)) return rawMime

  const ext = getFileExtension(file.name)
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'png') return 'image/png'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'heic') return 'image/heic'
  if (ext === 'heif') return 'image/heif'

  return await sniffImageMimeFromHeader(file)
}

async function decodeViaHtmlImage(blob: Blob): Promise<DecodedBitmapSource> {
  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Không thể giải mã dữ liệu ảnh.'))
      el.src = url
    })
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      drawToCanvas(ctx, sx, sy, sw, sh, dx, dy, dw, dh) {
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
      },
      release() {
        URL.revokeObjectURL(url)
      },
    }
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}

async function convertHeicBlobToJpeg(file: File, quality: number): Promise<Blob> {
  const mod = await import('heic2any')
  const converter = mod.default
  const out = await converter({
    blob: file,
    toType: 'image/jpeg',
    quality,
  })
  const first = Array.isArray(out) ? out[0] : out
  if (!(first instanceof Blob) || first.size === 0) {
    throw new Error('Không thể chuyển đổi ảnh HEIC/HEIF.')
  }
  return first
}

export async function decodeImageSourceSafe(
  file: File,
  preferredHeicQuality = 0.9,
): Promise<{ source: DecodedBitmapSource; wasHeicConverted: boolean; detectedMime: string }> {
  const detectedMime = await detectNormalizedImageMime(file)
  const isHeic = HEIC_MIME_SET.has(detectedMime) || isHeicLikeFile(file)

  if (!detectedMime && !file.type.startsWith('image/')) {
    throw new Error(`Định dạng "${file.name}" không được hỗ trợ. Chỉ chấp nhận JPG, PNG, WebP, HEIC hoặc HEIF.`)
  }

  // Try native createImageBitmap first (works natively on iOS Safari for HEIC too!)
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image', premultiplyAlpha: 'none' })
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          detectedMime,
          wasHeicConverted: false,
          source: {
            width: bitmap.width,
            height: bitmap.height,
            drawToCanvas(ctx, sx, sy, sw, sh, dx, dy, dw, dh) {
              ctx.drawImage(bitmap, sx, sy, sw, sh, dx, dy, dw, dh)
            },
            release() {
              bitmap.close()
            },
          },
        }
      }
      bitmap.close()
    }
  } catch {
    // Fall through to <img> or HEIC converter
  }

  if (isHeic) {
    try {
      const jpegBlob = await convertHeicBlobToJpeg(file, preferredHeicQuality)
      const decoded = await decodeViaHtmlImage(jpegBlob)
      return { source: decoded, wasHeicConverted: true, detectedMime: 'image/jpeg' }
    } catch {
      // Fallback attempt via <img> in case browser actually supports HEIC despite createImageBitmap throwing
      try {
        const decoded = await decodeViaHtmlImage(file)
        return { source: decoded, wasHeicConverted: false, detectedMime }
      } catch {
        throw new Error(`Không thể đọc ảnh HEIC/HEIF "${file.name}". Vui lòng chọn JPG/PNG hoặc chụp lại.`)
      }
    }
  }

  try {
    const decoded = await decodeViaHtmlImage(file)
    return { source: decoded, wasHeicConverted: false, detectedMime: detectedMime || 'image/jpeg' }
  } catch {
    throw new Error(`Ảnh "${file.name}" bị hỏng hoặc không đúng định dạng JPG, PNG, WebP, HEIC/HEIF.`)
  }
}

function replaceExtension(name: string, ext: 'jpg' | 'png' | 'webp'): string {
  const cleaned = (name || 'photo').trim().replace(/[\\/]+/g, '_')
  const stripped = cleaned.includes('.') ? cleaned.replace(/\.[^.]+$/, '') : cleaned
  return `${stripped || 'photo'}.${ext}`
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mimeType, quality))
}

export interface PrepareUploadImageOptions {
  documentMode?: boolean
  maxDimension?: number
  targetMaxBytes?: number
  hardMaxBytes?: number
}

/**
 * Prepares any mobile/desktop image (JPG, PNG, WebP, HEIC/HEIF) for upload:
 * - Converts HEIC/HEIF to crisp web-compatible JPEG so all devices can preview it.
 * - Preserves aspect ratio (NO 16:9 cropping) and keeps high resolution for documents/Song nưng.
 * - Compresses oversized camera photos cleanly within R2 size limits.
 * - Ensures output filename extension strictly matches MIME type.
 */
export async function prepareImageForUpload(
  file: File,
  options: PrepareUploadImageOptions = {},
): Promise<File> {
  const documentMode = Boolean(options.documentMode)
  const maxDimension = options.maxDimension ?? (documentMode ? 2560 : 2048)
  const targetMaxBytes = options.targetMaxBytes ?? (documentMode ? 3.5 * 1024 * 1024 : 1.6 * 1024 * 1024)
  const hardMaxBytes = options.hardMaxBytes ?? 9.5 * 1024 * 1024

  const detectedMime = await detectNormalizedImageMime(file)
  const isHeic = HEIC_MIME_SET.has(detectedMime) || isHeicLikeFile(file)

  const { source, detectedMime: resolvedMime } = await decodeImageSourceSafe(
    file,
    documentMode ? 0.92 : 0.86,
  )

  try {
    const extKey = WEB_IMAGE_MIME_MAP[resolvedMime]
    const needsResize = source.width > maxDimension || source.height > maxDimension
    const needsCompress = file.size > targetMaxBytes
    const isWebSafe = Boolean(extKey) && !isHeic

    // Keep compact web-safe files intact (preserves PNG scan sharpness and avoids needless re-encode)
    if (isWebSafe && !needsResize && !needsCompress && file.size > 0 && file.size <= hardMaxBytes) {
      const normalizedName = replaceExtension(file.name, extKey)
      if (file.type === resolvedMime && file.name === normalizedName) {
        return file
      }
      return new File([file], normalizedName, {
        type: resolvedMime,
        lastModified: file.lastModified || Date.now(),
      })
    }

    const scale = Math.min(1, maxDimension / Math.max(source.width, source.height))
    let width = Math.max(1, Math.round(source.width * scale))
    let height = Math.max(1, Math.round(source.height * scale))

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.')
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    const baseQuality = documentMode ? 0.9 : 0.85
    const qualities = [baseQuality, Math.max(0.74, baseQuality - 0.08), 0.72]

    for (let scaleAttempt = 0; scaleAttempt < 3; scaleAttempt += 1) {
      canvas.width = width
      canvas.height = height
      ctx.clearRect(0, 0, width, height)
      // Fill white behind transparent PNG/WebP when encoding JPEG so text doesn't turn black
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      source.drawToCanvas(ctx, 0, 0, source.width, source.height, 0, 0, width, height)

      // Keep crisp PNG for modest PNG documents if under targetMaxBytes
      if (documentMode && extKey === 'png' && scaleAttempt === 0) {
        const pngBlob = await canvasToBlobAsync(canvas, 'image/png')
        if (pngBlob && pngBlob.size <= targetMaxBytes) {
          return new File([pngBlob], replaceExtension(file.name, 'png'), {
            type: 'image/png',
            lastModified: Date.now(),
          })
        }
      }

      for (const q of qualities) {
        const jpegBlob = await canvasToBlobAsync(canvas, 'image/jpeg', q)
        if (jpegBlob && (jpegBlob.size <= targetMaxBytes || (scaleAttempt === 2 && jpegBlob.size <= hardMaxBytes))) {
          return new File([jpegBlob], replaceExtension(file.name, 'jpg'), {
            type: 'image/jpeg',
            lastModified: Date.now(),
          })
        }
      }

      width = Math.max(800, Math.round(width * 0.78))
      height = Math.max(600, Math.round(height * 0.78))
    }

    const fallbackBlob = await canvasToBlobAsync(canvas, 'image/jpeg', 0.72)
    if (fallbackBlob && fallbackBlob.size <= 10 * 1024 * 1024) {
      return new File([fallbackBlob], replaceExtension(file.name, 'jpg'), {
        type: 'image/jpeg',
        lastModified: Date.now(),
      })
    }
    throw new Error(`Ảnh "${file.name}" quá lớn và không thể nén dưới 10 MB.`)
  } finally {
    source.release()
  }
}

/**
 * Resize an image file to a landscape thumbnail (16:9 aspect ratio).
 * Handles HEIC/HEIF fallback, EXIF orientation, and portrait center-crop.
 */
export async function resizeImage(
  file: File,
  targetWidth: number = 800,
  quality: number = 0.75
): Promise<Blob> {
  const { source } = await decodeImageSourceSafe(file, quality)
  try {
    const isPortrait = source.height > source.width
    const targetHeight = Math.round(targetWidth * 9 / 16)

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight

    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    if (isPortrait) {
      const cropHeight = Math.round(source.width * 16 / 9)
      const sx = 0
      const sy = Math.max(0, Math.round((source.height - cropHeight) / 2))
      const sw = source.width
      const sh = Math.min(cropHeight, source.height - sy)
      source.drawToCanvas(ctx, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight)
    } else {
      const scale = Math.min(targetWidth / source.width, targetHeight / source.height)
      const dw = Math.round(source.width * scale)
      const dh = Math.round(source.height * scale)
      const dx = Math.round((targetWidth - dw) / 2)
      const dy = Math.round((targetHeight - dh) / 2)
      source.drawToCanvas(ctx, 0, 0, source.width, source.height, dx, dy, dw, dh)
    }

    const blob = await canvasToBlobAsync(canvas, 'image/jpeg', quality)
    if (!blob) throw new Error('Không thể tạo thumbnail ảnh.')
    return blob
  } finally {
    source.release()
  }
}
