import { apiGet, apiPost, apiPut, getApiBaseUrl } from '../services/api.client'
import { directPutToPresignedR2, type WhiteLabelSite } from '../components/WhiteLabelSitesEditor'
import { DEFAULT_SITE_SETTINGS } from '../public/contactConfig'

export interface ManagedSiteSummary extends WhiteLabelSite {
  isPrimaryVtAuto?: boolean
}

const ALLOWED_LOGO_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const MAX_LOGO_BYTES = 2 * 1024 * 1024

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
  const resolvedName = str('site_name', 'VT AUTO')
  return {
    id: 'vtauto',
    name: resolvedName,
    brand_key: 'vtauto',
    origin: publicUrl,
    status: 'active',
    isPrimaryVtAuto: true,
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
      tiktokUrl: str('tiktok_url', DEFAULT_SITE_SETTINGS.tiktokUrl),
      tiktokDisplay: str('tiktok_display', DEFAULT_SITE_SETTINGS.tiktokDisplay),
      socialTitle: typeof s.social_title === 'string' ? s.social_title : 'VT AUTO — Xe cũ Hàn Quốc',
      socialDescription: typeof s.social_description === 'string' ? s.social_description : 'Chuyên mua bán ô tô đã qua sử dụng uy tín tại Hàn Quốc',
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

  if (mode === 'partner') {
    return apiPut<WhiteLabelSite>(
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
  }

  if (mode === 'admin' && String(site.id) === 'vtauto') {
    const rawHeight = Number(mergedBranding.logoHeight)
    const logoHeight = Number.isFinite(rawHeight) ? Math.min(96, Math.max(24, Math.round(rawHeight))) : 48
    const saved = await apiPut<Record<string, unknown>>('/api/website-settings', {
      site_name: String(mergedBranding.siteName || resolvedName || 'VT AUTO'),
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
    }, { timeoutMs: 20000 })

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
      },
    }
  }

  return apiPut<WhiteLabelSite>(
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

export async function uploadSiteLogoToR2(
  mode: 'admin' | 'partner',
  siteId: string,
  file: File,
  signal?: AbortSignal,
): Promise<string> {
  if (!ALLOWED_LOGO_MIME_TYPES.has(file.type)) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng PNG, JPEG hoặc WebP.')
  }
  if (!file.size || file.size > MAX_LOGO_BYTES) {
    throw new Error('Dung lượng ảnh tối đa là 2 MB.')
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

  const presignPayload =
    mode === 'partner'
      ? { fileName: file.name || 'logo.png', fileSize: file.size, mimeType: file.type }
      : { siteId: isNumericSiteId ? String(siteId) : null, fileName: file.name || 'logo.png', fileSize: file.size, mimeType: file.type }

  const presign = await apiPost<{ uploadUrl: string; key: string; path?: string }>(
    presignUrl,
    presignPayload,
    { signal, timeoutMs: 15000 },
  )
  if (!presign?.uploadUrl || !presign?.key) {
    throw new Error('Máy chủ không trả về URL tải ảnh lên R2.')
  }

  await directPutToPresignedR2(presign.uploadUrl, file, signal ?? new AbortController().signal, 25000)

  const confirmed = await apiPost<{ verified?: boolean; path?: string; assetPath?: string }>(
    confirmUrl,
    { key: presign.key },
    { signal, timeoutMs: 15000 },
  )

  const rawPath = confirmed?.path || confirmed?.assetPath || presign.path || ''
  if (!rawPath) {
    throw new Error('Máy chủ không trả về đường dẫn ảnh sau khi xác nhận.')
  }
  return resolveAssetUrl(rawPath)
}
