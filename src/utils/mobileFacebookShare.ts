/** Android uses the native sharesheet. Never assume the receiving app accepts text + images. */
export function isAndroidShareDevice(info: { userAgent: string; userAgentData?: { platform?: string } }): boolean {
  return /android/i.test(info.userAgent) || /^android$/i.test(info.userAgentData?.platform || '')
}

export interface MobileFacebookDraft {
  vehicleId: string
  name: string
  text: string
  files: File[]
  preparedAt: number
}

export function mobileSharePayload(draft: Pick<MobileFacebookDraft, 'text' | 'files'>, canShare?: (data: ShareData) => boolean): ShareData | null {
  if (!canShare || !draft.files.length) return null
  // Share actual images only. Mixing a caption into the payload can lead the
  // Android receiver to treat it as text/link sharing and omit the attachments.
  const imagesOnly: ShareData = { files: draft.files }
  try {
    if (canShare(imagesOnly)) return imagesOnly
  } catch {
    // Unsupported browser or invalid payload. Do not silently send only text.
  }
  return null
}

// Chromium Android's Web Share implementation rejects more than 10 files
// or more than 50 MiB in one request. Never silently discard the other files.
export function mobileCompatibleShareFiles(files: File[], maxCount = 10, maxBytes = 50 * 1024 * 1024): File[] {
  const result: File[] = []
  let total = 0
  for (const file of files) {
    if (result.length >= maxCount || total + file.size > maxBytes) break
    result.push(file)
    total += file.size
  }
  return result
}

export function mobileFacebookFile(image: { bytes: Uint8Array; extension: string }, index: number): File {
  const mime = image.extension === 'png' ? 'image/png' : image.extension === 'jpg' ? 'image/jpeg' : ''
  if (!mime) throw new Error('Định dạng ảnh không hỗ trợ chia sẻ.')
  // Copy to a plain ArrayBuffer (TS 5.9 distinguishes SharedArrayBuffer from BlobPart).
  return new File([new Uint8Array(image.bytes).buffer], `${String(index + 1).padStart(2, '0')}.${image.extension}`, { type: mime })
}

export function mobileDraftExpired(draft: Pick<MobileFacebookDraft, 'preparedAt'>, now = Date.now()): boolean {
  return now - draft.preparedAt > 5 * 60_000
}

