import { apiGet, apiPost, apiPut, getApiBaseUrl } from '../services/api.client'
import { directPutToPresignedR2, type WhiteLabelSite } from '../components/WhiteLabelSitesEditor'
import { DEFAULT_SITE_SETTINGS } from '../public/contactConfig'
import { buildPrimarySiteSettingsPatch, verifyPrimarySocialSave } from './primarySiteSettingsPatch'
import { normalizeSiteCode, resolveSiteUiVersion } from '../public/uiVersionRegistry'
import {
  buildPartnerDefaultAboutConfig,
  DEFAULT_VT_ABOUT_CONFIG,
  buildPrimaryDefaultAboutConfig,
  normalizeAboutConfig,
  type AboutPageConfig,
} from '../public/aboutConfig'

export interface ManagedSiteSummary extends WhiteLabelSite {
  isPrimaryVtAuto?: boolean
  about_config?: AboutPageConfig
}

const ALLOWED_LOGO_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const MAX_LOGO_BYTES = 2 * 1024 * 1024
export const MAX_BANNER_IMAGES = 10

export function normalizeBannerImages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const result: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim()
    if (!trimmed) continue
    if (/^https?:\/\//i.test(trimmed) || /^\/api\/branding-assets\//.test(trimmed)) {
      result.push(resolveAssetUrl(trimmed))
    }
    if (result.length >= MAX_BANNER_IMAGES) break
  }
  return result
}

function logoErrorMessage(err: unknown, stage: string): string {
  const apiErr = err as { statusCode?: number; errorCode?: string; details?: { message?: string }; message?: string }
  if (apiErr?.statusCode === 401 || apiErr?.statusCode === 403 || apiErr?.errorCode === 'unauthorized') {
    return 'Phiên đăng nhập không còn hiệu lực hoặc không có quyền tải logo. Vui lòng đăng nhập lại.'
  }
  if (apiErr?.statusCode === 400) {
    return apiErr.details?.message || apiErr.message || `${stage} bị từ chối: dữ liệu ảnh hoặc siteId không hợp lệ.`
  }
  if (apiErr?.statusCode === 404) return `${stage} thất bại: không tìm thấy website hoặc tệp ảnh.`
  if (apiErr?.statusCode === 413) return `${stage} thất bại: ảnh vượt quá giới hạn 2 MB.`
  return apiErr?.message || `${stage} thất bại. Vui lòng thử lại.`
}

async function optimizeLogoFile(file: File): Promise<File> {
  const extensionType = /\.jpe?g$/i.test(file.name) ? 'image/jpeg' : /\.webp$/i.test(file.name) ? 'image/webp' : /\.png$/i.test(file.name) ? 'image/png' : ''
  const declaredType = file.type || extensionType
  if (!ALLOWED_LOGO_MIME_TYPES.has(declaredType)) {
    throw new Error('Không nhận diện được ảnh. Chỉ hỗ trợ PNG, JPEG hoặc WebP.')
  }
  if (file.size <= MAX_LOGO_BYTES && file.type === declaredType) return file

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image', premultiplyAlpha: 'none' })
  } catch {
    throw new Error('File không phải ảnh PNG, JPEG hoặc WebP hợp lệ hoặc đã bị hỏng.')
  }

  try {
    const maxDimension = 2400
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
    let width = Math.max(1, Math.round(bitmap.width * scale))
    let height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh logo.')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    for (let attempt = 0; attempt < 6; attempt += 1) {
      canvas.width = width
      canvas.height = height
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(bitmap, 0, 0, width, height)
      const preferredType = declaredType === 'image/jpeg' ? 'image/jpeg' : 'image/png'
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, preferredType, preferredType === 'image/jpeg' ? 0.86 : undefined))
      if (blob && blob.size <= MAX_LOGO_BYTES) {
        return new File([blob], file.name.replace(/\.[^.]+$/, preferredType === 'image/jpeg' ? '.jpg' : '.png'), { type: preferredType, lastModified: Date.now() })
      }
      // PNG keeps transparency; if it is still too large, WebP also preserves alpha and compresses better.
      const webp = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86))
      if (webp && webp.size <= MAX_LOGO_BYTES) {
        return new File([webp], file.name.replace(/\.[^.]+$/, '.webp'), { type: 'image/webp', lastModified: Date.now() })
      }
      width = Math.max(320, Math.round(width * 0.78))
      height = Math.max(320, Math.round(height * 0.78))
    }
  } finally {
    bitmap.close()
  }
  throw new Error('Không thể tối ưu logo xuống dưới 2 MB mà vẫn giữ chất lượng ảnh.')
}

async function optimizeBannerFile(file: File): Promise<File> {
  const extensionType = /\.jpe?g$/i.test(file.name) ? 'image/jpeg' : /\.webp$/i.test(file.name) ? 'image/webp' : /\.png$/i.test(file.name) ? 'image/png' : ''
  const declaredType = file.type || extensionType
  if (!ALLOWED_LOGO_MIME_TYPES.has(declaredType)) {
    throw new Error('Không nhận diện được ảnh banner. Chỉ hỗ trợ PNG, JPEG hoặc WebP.')
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image', premultiplyAlpha: 'none' })
  } catch {
    throw new Error('File không phải ảnh PNG, JPEG hoặc WebP hợp lệ hoặc đã bị hỏng.')
  }

  try {
    const maxDimension = 1800
    const alreadyCompact =
      file.size > 0 &&
      file.size <= 350 * 1024 &&
      bitmap.width <= maxDimension &&
      bitmap.height <= maxDimension &&
      file.type === declaredType
    if (alreadyCompact) {
      return file
    }

    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
    let width = Math.max(1, Math.round(bitmap.width * scale))
    let height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh banner.')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    for (let attempt = 0; attempt < 6; attempt += 1) {
      canvas.width = width
      canvas.height = height
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(bitmap, 0, 0, width, height)
      const candidates: Array<{ mime: 'image/webp' | 'image/jpeg' | 'image/png'; ext: string; blob: Blob | null }> = []
      const webpBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85))
      candidates.push({ mime: 'image/webp', ext: '.webp', blob: webpBlob })
      if (declaredType === 'image/jpeg') {
        const jpgBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
        candidates.push({ mime: 'image/jpeg', ext: '.jpg', blob: jpgBlob })
      } else if (declaredType === 'image/png' && file.size <= MAX_LOGO_BYTES) {
        const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
        candidates.push({ mime: 'image/png', ext: '.png', blob: pngBlob })
      }
      const valid = candidates
        .filter((c): c is { mime: 'image/webp' | 'image/jpeg' | 'image/png'; ext: string; blob: Blob } => Boolean(c.blob && c.blob.size <= MAX_LOGO_BYTES))
        .sort((a, b) => a.blob.size - b.blob.size)
      if (valid.length > 0) {
        const best = valid[0]
        if (file.size <= MAX_LOGO_BYTES && bitmap.width <= maxDimension && bitmap.height <= maxDimension && best.blob.size >= file.size && file.type === declaredType) {
          return file
        }
        return new File([best.blob], file.name.replace(/\.[^.]+$/, best.ext), { type: best.mime, lastModified: Date.now() })
      }
      width = Math.max(480, Math.round(width * 0.8))
      height = Math.max(160, Math.round(height * 0.8))
    }
  } finally {
    bitmap.close()
  }
  throw new Error('Không thể tối ưu ảnh banner xuống dưới 2 MB mà vẫn giữ chất lượng ảnh.')
}

function resolveAssetUrl(pathOrUrl: string): string {
  const trimmed = (pathOrUrl || '').trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  const base = getApiBaseUrl().replace(/\/+$/, '')
  const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return `${base}${path}`
}

export async function fetchPrimaryVtAutoFallbackSite(publicUrl: string): Promise<ManagedSiteSummary> {
  let row: Record<string, unknown> | null = null
  try {
    const res = await apiGet<Record<string, unknown> & { settings?: Record<string, unknown> }>('/api/website-settings', { timeoutMs: 10000 })
    row = res?.settings || res || null
  } catch {
    row = null
  }
  const s = row || {}
  const str = (key: string, fallback = '') => (typeof s[key] === 'string' && (s[key] as string).trim() ? (s[key] as string) : fallback)
  const rawHeight = typeof s.logo_height === 'number' && Number.isFinite(s.logo_height) ? s.logo_height : 48
  const resolvedName = str('site_name', 'DXEHAN')
  const siteCode = normalizeSiteCode(typeof s.site_code === 'string' ? s.site_code : 'vtauto', true)
  const resolvedUi = resolveSiteUiVersion(s.ui_version, siteCode, true, Boolean(s.auto_update_ui))
  return {
    id: 'vtauto',
    name: resolvedName,
    brand_key: siteCode,
    origin: publicUrl,
    status: 'active',
    isPrimaryVtAuto: true,
    ui_version: resolvedUi.id,
    previous_ui_version: typeof s.previous_ui_version === 'string' ? s.previous_ui_version : 'vtauto-v1',
    auto_update_ui: Boolean(s.auto_update_ui),
    about_config: normalizeAboutConfig(s.about_config, resolveAssetUrl, buildPrimaryDefaultAboutConfig(resolvedName)),
    branding: {
      isPrimaryVtAuto: true,
      siteName: resolvedName,
      slogan: typeof s.slogan === 'string' ? s.slogan : 'Xe cũ chất lượng tại Hàn Quốc',
      logoUrl: typeof s.logo_url === 'string' ? s.logo_url : '',
      logoHeight: Math.min(96, Math.max(24, rawHeight)),
      phoneDisplay: str('phone_display', DEFAULT_SITE_SETTINGS.phoneDisplay),
      phoneRaw: str('phone_raw', DEFAULT_SITE_SETTINGS.phoneRaw),
      address1: str('office_address_1', DEFAULT_SITE_SETTINGS.address1),
      address2: str('office_address_2', DEFAULT_SITE_SETTINGS.address2),
      kakaoUrl: str('kakao_url', DEFAULT_SITE_SETTINGS.kakaoUrl),
      zaloUrl: typeof s.zalo_url === 'string' ? s.zalo_url : '',
      facebookUrl: str('facebook_url', DEFAULT_SITE_SETTINGS.facebookUrl),
      messengerUrl: str('messenger_url', DEFAULT_SITE_SETTINGS.messengerUrl),
      tiktokUrl: typeof s.tiktok_url === 'string' ? s.tiktok_url : '',
      tiktokDisplay: typeof s.tiktok_url === 'string' && s.tiktok_url.trim() && typeof s.tiktok_display === 'string' ? s.tiktok_display : '',
      socialTitle: typeof s.social_title === 'string' && s.social_title.trim() ? s.social_title : `${resolvedName} — Xe cũ tại Hàn Quốc`,
      socialDescription:
        typeof s.social_description === 'string' && s.social_description.trim()
          ? s.social_description
          : 'Chuyên mua bán ô tô cũ tại Hàn Quốc. Đa dạng dòng xe, giá cả minh bạch, tư vấn tận tâm.',
      socialImageUrl: typeof s.social_image_url === 'string' ? s.social_image_url : '',
      faviconUrl: typeof s.favicon_url === 'string' ? s.favicon_url : '',
      bannerEnabled: Boolean(s.banner_enabled ?? s.bannerEnabled),
      bannerImages: normalizeBannerImages(s.banner_images ?? s.bannerImages),
    },
  }
}

export async function fetchAdminManagedSites(): Promise<ManagedSiteSummary[]> {
  const sites = await apiGet<WhiteLabelSite[]>('/api/branding/sites', { timeoutMs: 15000 })
  return (sites || []).map((s) => {
    const b = (s.branding || {}) as Record<string, unknown>
    const isPrimaryVtAuto =
      b.isPrimaryVtAuto === true ||
      s.brand_key === 'vtauto'
    return {
      ...s,
      isPrimaryVtAuto,
    }
  })
}

export async function saveSiteBrandingFields(
  mode: 'admin' | 'partner',
  site: WhiteLabelSite,
  patch: Record<string, unknown>,
  nextSiteName?: string,
): Promise<WhiteLabelSite> {
  const existingBranding = ((site.branding || {}) as Record<string, unknown>)
  const mergedBranding: Record<string, unknown> = {
    ...existingBranding,
    ...patch,
  }
  const siteAny = site as unknown as { updated_at?: string }
  const resolvedName = (nextSiteName || site.name || '').trim() || site.name

  const rawLogoHeight = Number(mergedBranding.logoHeight)
  const persistedLogoHeight = Number.isFinite(rawLogoHeight)
    ? Math.min(96, Math.max(24, Math.round(rawLogoHeight)))
    : 48
  // Keep the logo fields explicit in the request. The branding merge is intentionally
  // allowlisted server-side, so these must remain present and numeric across both Admin
  // and Partner Domain Admin saves.
  mergedBranding.logoUrl = String(mergedBranding.logoUrl ?? '')
  mergedBranding.logoHeight = persistedLogoHeight
  if (Array.isArray(patch.bannerImages) && patch.bannerImages.length > MAX_BANNER_IMAGES) {
    throw new Error(`Tối đa ${MAX_BANNER_IMAGES} ảnh banner trang chủ.`)
  }
  mergedBranding.bannerEnabled = Boolean(mergedBranding.bannerEnabled)
  mergedBranding.bannerImages = normalizeBannerImages(mergedBranding.bannerImages)

  if (mode === 'partner') {
    const updated = await apiPut<WhiteLabelSite>(
      `/api/partner/sites/${encodeURIComponent(String(site.id))}/branding`,
      {
        siteName: resolvedName,
        branding: mergedBranding,
        baseUpdatedAt: siteAny.updated_at || null,
        baseBranding: site.branding,
        baseName: site.name,
      },
      { timeoutMs: 20000 },
    )
    const updatedBranding = ((updated?.branding || {}) as Record<string, unknown>)
    const returnedHeight = Number(updatedBranding.logoHeight)
    if (String(updatedBranding.logoUrl ?? '') !== String(mergedBranding.logoUrl) || !Number.isFinite(returnedHeight) || returnedHeight !== persistedLogoHeight) {
      throw new Error('Máy chủ chưa xác nhận logo mới và kích thước logo đã lưu. Vui lòng thử lại.')
    }
    return updated
  }

  if (mode === 'admin' && String(site.id) === 'vtauto') {
    const rawHeight = Number(mergedBranding.logoHeight)
    const logoHeight = Number.isFinite(rawHeight) ? Math.min(96, Math.max(24, Math.round(rawHeight))) : 48
    const prepared = {
      site_name: String(mergedBranding.siteName || resolvedName || 'DXEHAN'),
      slogan: String(mergedBranding.slogan ?? ''),
      logo_url: String(mergedBranding.logoUrl ?? ''),
      logo_height: logoHeight,
      office_address_1: String(mergedBranding.address1 ?? ''),
      office_address_2: String(mergedBranding.address2 ?? ''),
      phone_display: String(mergedBranding.phoneDisplay ?? ''),
      phone_raw: String(mergedBranding.phoneRaw ?? ''),
      kakao_url: String(mergedBranding.kakaoUrl ?? ''),
      zalo_url: String(mergedBranding.zaloUrl ?? ''),
      tiktok_url: String(mergedBranding.tiktokUrl ?? ''),
      tiktok_display: String(mergedBranding.tiktokDisplay ?? ''),
      facebook_url: String(mergedBranding.facebookUrl ?? ''),
      messenger_url: String(mergedBranding.messengerUrl ?? ''),
      social_title: String(mergedBranding.socialTitle ?? ''),
      social_description: String(mergedBranding.socialDescription ?? ''),
      social_image_url: String(mergedBranding.socialImageUrl ?? ''),
      favicon_url: String(mergedBranding.faviconUrl ?? ''),
      banner_enabled: Boolean(mergedBranding.bannerEnabled),
      banner_images: normalizeBannerImages(mergedBranding.bannerImages),
    }
    const payload = buildPrimarySiteSettingsPatch(patch, prepared, nextSiteName)
    const saved = await apiPut<Record<string, unknown>>('/api/website-settings', payload, { timeoutMs: 20000 })
    verifyPrimarySocialSave(payload, saved)

    const nextName = typeof saved?.site_name === 'string' && saved.site_name.trim() ? saved.site_name : resolvedName
    return {
      ...site,
      name: nextName,
      branding: {
        ...mergedBranding,
        siteName: nextName,
        slogan: typeof saved?.slogan === 'string' ? saved.slogan : String(mergedBranding.slogan ?? ''),
        logoUrl: typeof saved?.logo_url === 'string' ? saved.logo_url : String(mergedBranding.logoUrl ?? ''),
        logoHeight: typeof saved?.logo_height === 'number' ? saved.logo_height : logoHeight,
        address1: typeof saved?.office_address_1 === 'string' ? saved.office_address_1 : String(mergedBranding.address1 ?? ''),
        address2: typeof saved?.office_address_2 === 'string' ? saved.office_address_2 : String(mergedBranding.address2 ?? ''),
        phoneDisplay: typeof saved?.phone_display === 'string' ? saved.phone_display : String(mergedBranding.phoneDisplay ?? ''),
        phoneRaw: typeof saved?.phone_raw === 'string' ? saved.phone_raw : String(mergedBranding.phoneRaw ?? ''),
        kakaoUrl: typeof saved?.kakao_url === 'string' ? saved.kakao_url : String(mergedBranding.kakaoUrl ?? ''),
        zaloUrl: typeof saved?.zalo_url === 'string' ? saved.zalo_url : String(mergedBranding.zaloUrl ?? ''),
        tiktokUrl: typeof saved?.tiktok_url === 'string' ? saved.tiktok_url : String(mergedBranding.tiktokUrl ?? ''),
        tiktokDisplay: typeof saved?.tiktok_display === 'string' ? saved.tiktok_display : String(mergedBranding.tiktokDisplay ?? ''),
        facebookUrl: typeof saved?.facebook_url === 'string' ? saved.facebook_url : String(mergedBranding.facebookUrl ?? ''),
        messengerUrl: typeof saved?.messenger_url === 'string' ? saved.messenger_url : String(mergedBranding.messengerUrl ?? ''),
        socialTitle: typeof saved?.social_title === 'string' ? saved.social_title : String(mergedBranding.socialTitle ?? ''),
        socialDescription: typeof saved?.social_description === 'string' ? saved.social_description : String(mergedBranding.socialDescription ?? ''),
        socialImageUrl: typeof saved?.social_image_url === 'string' ? saved.social_image_url : String(mergedBranding.socialImageUrl ?? ''),
        faviconUrl: typeof saved?.favicon_url === 'string' ? saved.favicon_url : String(mergedBranding.faviconUrl ?? ''),
        bannerEnabled: typeof saved?.banner_enabled === 'boolean' ? saved.banner_enabled : Boolean(mergedBranding.bannerEnabled),
        bannerImages: saved?.banner_images !== undefined ? normalizeBannerImages(saved.banner_images) : normalizeBannerImages(mergedBranding.bannerImages),
      },
    }
  }

  const updated = await apiPut<WhiteLabelSite>(
    `/api/branding/sites/${encodeURIComponent(String(site.id))}`,
    {
      name: resolvedName,
      origin: site.origin,
      status: site.status,
      brand_key: site.brand_key,
      branding: mergedBranding,
      baseUpdatedAt: siteAny.updated_at || null,
      baseBranding: site.branding,
      baseName: site.name,
    },
    { timeoutMs: 20000 },
  )
  const updatedBranding = ((updated?.branding || {}) as Record<string, unknown>)
  const returnedHeight = Number(updatedBranding.logoHeight)
  if (String(updatedBranding.logoUrl ?? '') !== String(mergedBranding.logoUrl) || !Number.isFinite(returnedHeight) || returnedHeight !== persistedLogoHeight) {
    throw new Error('Máy chủ chưa xác nhận logo mới và kích thước logo đã lưu. Vui lòng thử lại.')
  }
  return updated
}

export async function createSitePreviewUrl(
  mode: 'admin' | 'partner',
  site: WhiteLabelSite,
  isPrimaryVtAuto = false,
): Promise<string> {
  if (mode === 'admin' && isPrimaryVtAuto) {
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    return `${origin}/?mode=public&primary=1`
  }

  const endpoint =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(String(site.id))}/preview-token`
      : `/api/preview/sites/${encodeURIComponent(String(site.id))}/token`

  const res = await apiPost<{ token: string }>(endpoint, undefined, { timeoutMs: 15000 })
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/?mode=public&previewScope=${encodeURIComponent(String(site.id))}#preview=${encodeURIComponent(res.token)}`
}

async function uploadBrandingAssetFileToR2(
  mode: 'admin' | 'partner',
  siteId: string,
  preparedFile: File,
  assetLabel: 'logo' | 'banner',
  signal?: AbortSignal,
): Promise<string> {
  const labelText = assetLabel === 'banner' ? 'ảnh banner' : 'logo'
  if (!preparedFile.size || preparedFile.size > MAX_LOGO_BYTES) {
    throw new Error(`Dung lượng ${labelText} sau tối ưu vẫn vượt quá 2 MB.`)
  }

  const isNumericSiteId = /^[1-9]\d{0,17}$/.test(String(siteId))
  if (mode === 'partner' && !isNumericSiteId) {
    throw new Error('Mã website đối tác không hợp lệ để tải ảnh.')
  }

  const presignUrl =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(siteId)}/assets/presigned-upload`
      : '/api/branding-assets/presigned-upload'
  const confirmUrl =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(siteId)}/assets/confirm-upload`
      : '/api/branding-assets/confirm-upload'

  const defaultName = assetLabel === 'banner' ? 'banner.webp' : 'logo.png'
  const presignPayload =
    mode === 'partner'
      ? { fileName: preparedFile.name || defaultName, fileSize: preparedFile.size, mimeType: preparedFile.type }
      : { siteId: isNumericSiteId ? String(siteId) : null, fileName: preparedFile.name || defaultName, fileSize: preparedFile.size, mimeType: preparedFile.type }

  let presign: { uploadUrl: string; key: string; path?: string }
  try {
    presign = await apiPost<{ uploadUrl: string; key: string; path?: string }>(
      presignUrl,
      presignPayload,
      { signal, timeoutMs: 15000 },
    )
  } catch (err) {
    throw new Error(logoErrorMessage(err, `Yêu cầu cấp URL tải ${labelText}`))
  }
  if (!presign?.uploadUrl || !presign?.key) {
    throw new Error(`Yêu cầu cấp URL tải ${labelText} thất bại: máy chủ không trả về presigned URL.`)
  }

  try {
    await directPutToPresignedR2(presign.uploadUrl, preparedFile, signal ?? new AbortController().signal, 25000)
  } catch (err) {
    throw new Error(`Tải ${labelText} lên R2 thất bại: ${err instanceof Error ? err.message : 'R2 không chấp nhận tệp.'}`)
  }

  let confirmed: { verified?: boolean; path?: string; assetPath?: string }
  try {
    confirmed = await apiPost<{ verified?: boolean; path?: string; assetPath?: string }>(
      confirmUrl,
      { key: presign.key },
      { signal, timeoutMs: 15000 },
    )
  } catch (err) {
    throw new Error(logoErrorMessage(err, `Xác nhận ${labelText}`))
  }

  const rawPath = confirmed?.path || confirmed?.assetPath || presign.path || ''
  if (!rawPath) {
    throw new Error('Máy chủ không trả về đường dẫn ảnh sau khi xác nhận.')
  }
  return resolveAssetUrl(rawPath)
}

export async function uploadSiteLogoToR2(
  mode: 'admin' | 'partner',
  siteId: string,
  file: File,
  signal?: AbortSignal,
): Promise<string> {
  const preparedFile = await optimizeLogoFile(file)
  return uploadBrandingAssetFileToR2(mode, siteId, preparedFile, 'logo', signal)
}

export async function uploadSiteBannerToR2(
  mode: 'admin' | 'partner',
  siteId: string,
  file: File,
  signal?: AbortSignal,
): Promise<string> {
  const preparedFile = await optimizeBannerFile(file)
  return uploadBrandingAssetFileToR2(mode, siteId, preparedFile, 'banner', signal)
}

export interface ResolvedUiShareCodeInfo {
  uiCode: string
  sourceSiteCode: string | null
  sourceSiteName: string
  requestedVersionId: string
  targetVersion: {
    id: string
    name: string
    family: 'v1' | 'v2'
    description: string
    immutable: boolean
    revision: string | null
    sourceVersionId: string | null
  }
}

export async function resolveUiShareCode(
  uiCode: string,
  targetSiteId?: string,
): Promise<ResolvedUiShareCodeInfo> {
  return apiPost<ResolvedUiShareCodeInfo>(
    '/api/branding/ui-clone/resolve',
    {
      uiCode: uiCode.trim().toLowerCase(),
      ...(targetSiteId ? { targetSiteId } : {}),
    },
    { timeoutMs: 15000 },
  )
}

export async function updateSiteUiVersion(
  site: WhiteLabelSite,
  payload: { uiVersion?: string; uiCode?: string; autoUpdateUi?: boolean; rollback?: boolean },
  isPrimaryVtAuto = false,
): Promise<ManagedSiteSummary> {
  if (isPrimaryVtAuto || String(site.id) === 'vtauto') {
    const saved = await apiPut<Record<string, unknown>>(
      '/api/website-settings/ui-version',
      payload,
      { timeoutMs: 15000 },
    )
    const siteCode = normalizeSiteCode(typeof saved?.site_code === 'string' ? saved.site_code : 'vtauto', true)
    const resolvedUi = resolveSiteUiVersion(saved?.ui_version, siteCode, true, Boolean(saved?.auto_update_ui))
    return {
      ...site,
      brand_key: siteCode,
      isPrimaryVtAuto: true,
      ui_version: resolvedUi.id,
      previous_ui_version: typeof saved?.previous_ui_version === 'string' ? saved.previous_ui_version : null,
      auto_update_ui: Boolean(saved?.auto_update_ui),
    }
  }

  const updated = await apiPut<WhiteLabelSite>(
    `/api/branding/sites/${encodeURIComponent(String(site.id))}/ui-version`,
    payload,
    { timeoutMs: 15000 },
  )
  return {
    ...updated,
    isPrimaryVtAuto: false,
  }
}

export async function createQuickPartnerSite(payload: {
  name: string
  brandKey: string
  origin: string | null
  uiVersion: string
}): Promise<ManagedSiteSummary> {
  const cleanName = payload.name.trim()
  const cleanCode = payload.brandKey.trim().toLowerCase()
  const created = await apiPost<WhiteLabelSite>(
    '/api/branding/sites',
    {
      name: cleanName,
      brand_key: cleanCode,
      origin: payload.origin,
      status: 'draft',
      enabled: false,
      ui_version: payload.uiVersion,
      branding: {
        siteName: cleanName,
      },
    },
    { timeoutMs: 20000 },
  )
  return {
    ...created,
    isPrimaryVtAuto: false,
  }
}

export async function saveVtAutoAboutConfig(aboutConfig: AboutPageConfig): Promise<AboutPageConfig> {
  const saved = await apiPut<Record<string, unknown>>(
    '/api/website-settings/about',
    aboutConfig,
    { timeoutMs: 20000 },
  )
  return normalizeAboutConfig(saved?.about_config ?? aboutConfig, resolveAssetUrl, DEFAULT_VT_ABOUT_CONFIG)
}

export async function saveSiteAboutConfig(
  mode: 'admin' | 'partner',
  site: WhiteLabelSite,
  aboutConfig: AboutPageConfig,
  isPrimaryVtAuto = false,
): Promise<AboutPageConfig> {
  if (isPrimaryVtAuto || String(site.id) === 'vtauto') {
    return saveVtAutoAboutConfig(aboutConfig)
  }
  const endpoint =
    mode === 'admin'
      ? `/api/branding/sites/${encodeURIComponent(String(site.id))}/about`
      : `/api/partner/sites/${encodeURIComponent(String(site.id))}/about`
  const saved = await apiPut<{ aboutConfig?: unknown; site?: WhiteLabelSite }>(
    endpoint,
    aboutConfig,
    { timeoutMs: 20000 },
  )
  return normalizeAboutConfig(
    saved?.aboutConfig ?? (saved?.site?.branding as Record<string, unknown> | undefined)?.aboutConfig ?? aboutConfig,
    resolveAssetUrl,
    buildPartnerDefaultAboutConfig(site.name || 'Showroom'),
  )
}

export async function uploadAboutPhotoToR2(
  mode: 'admin' | 'partner',
  siteId: string,
  file: File,
  signal?: AbortSignal,
): Promise<string> {
  return uploadSiteBannerToR2(mode, siteId, file, signal)
}
