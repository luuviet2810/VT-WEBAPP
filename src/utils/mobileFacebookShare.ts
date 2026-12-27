/** Mobile browsers use the native sharesheet. Never assume the receiving app accepts text + images. */
export function isAndroidShareDevice(info: { userAgent: string; userAgentData?: { platform?: string } }): boolean {
  return /android/i.test(info.userAgent) || /^android$/i.test(info.userAgentData?.platform || '')
}

export function isIOSShareDevice(info: { userAgent: string; platform?: string; maxTouchPoints?: number }): boolean {
  return /iPhone|iPad|iPod/i.test(info.userAgent) ||
    (info.platform === 'MacIntel' && (info.maxTouchPoints ?? 0) > 1)
}

export function isMobileShareDevice(info: { userAgent: string; userAgentData?: { platform?: string }; platform?: string; maxTouchPoints?: number }): boolean {
  return isAndroidShareDevice(info) || isIOSShareDevice(info)
}

/** Android companion receives public caption and vehicle ID only; it fetches fresh public images itself. */
export function androidAssistantUrl(draft: Pick<MobileFacebookDraft, 'vehicleId' | 'text' | 'files' | 'vehiclePhotoCount' | 'preparedAt'>): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(draft.vehicleId)
    || !draft.text.trim() || draft.text.length > 6000 || !Number.isInteger(draft.vehiclePhotoCount)
    || draft.vehiclePhotoCount < 1 || draft.files.length !== draft.vehiclePhotoCount + 1 || draft.files.length > 100) {
    throw new Error('Bản nháp không hợp lệ cho VT AUTO Assistant.')
  }
  // Keep count as the actual vehicle image count so the older APK can still share the car photos.
  const params = new URLSearchParams({ id: draft.vehicleId, text: draft.text, count: String(draft.vehiclePhotoCount), t: String(draft.preparedAt), guide: '1' })
  return `intent://post?${params.toString()}#Intent;scheme=vtauto-assistant;package=kr.vtauto.assistant;end`
}

export interface MobileFacebookDraft {
  vehicleId: string
  name: string
  text: string
  files: File[]
  vehiclePhotoCount: number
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
export function mobileCompatibleShareFiles(files: File[], maxCount = 10, maxBytes = 50 * 1024 * 1024, preserveGuide = false): File[] {
  // When a browser limits a draft, reserve one slot and its bytes for the final guide.
  // Keep at least one vehicle photo; the guide alone is not a vehicle post.
  const guide = preserveGuide && files.length > 1 ? files[files.length - 1] : undefined
  if (preserveGuide && (!guide || maxCount < 2 || guide.size > maxBytes)) return []
  const candidates = guide ? files.slice(0, -1) : files
  const result: File[] = []
  let total = guide?.size ?? 0
  for (const file of candidates) {
    if (result.length >= maxCount - (guide ? 1 : 0) || total + file.size > maxBytes) break
    result.push(file)
    total += file.size
  }
  return guide && result.length ? [...result, guide] : result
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

