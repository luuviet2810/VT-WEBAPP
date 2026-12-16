import { apiGet, apiPost, apiPut } from '../services/api.client'
import type { WhiteLabelSite } from '../components/WhiteLabelSitesEditor'
import { DEFAULT_SITE_SETTINGS } from '../public/contactConfig'

export interface ManagedSiteSummary extends WhiteLabelSite {
  isPrimaryVtAuto?: boolean
}

export async function fetchPrimaryVtAutoFallbackSite(publicUrl: string): Promise<ManagedSiteSummary> {
  let row: Record<string, string> | null = null
  try {
    const res = await apiGet<{ settings?: Record<string, string> }>('/api/website-settings', { timeoutMs: 10000 })
    row = res?.settings || (res as unknown as Record<string, string>)
  } catch {
    row = null
  }
  const s = row || {}
  return {
    id: 'vtauto',
    name: 'VT AUTO',
    brand_key: 'vtauto',
    origin: publicUrl,
    status: 'active',
    isPrimaryVtAuto: true,
    branding: {
      isPrimaryVtAuto: true,
      siteName: 'VT AUTO',
      slogan: 'Xe cũ chất lượng tại Hàn Quốc',
      logoUrl: '',
      logoHeight: 48,
      phoneDisplay: s.phone_display || DEFAULT_SITE_SETTINGS.phoneDisplay,
      phoneRaw: s.phone_raw || DEFAULT_SITE_SETTINGS.phoneRaw,
      address1: s.office_address_1 || DEFAULT_SITE_SETTINGS.address1,
      address2: s.office_address_2 || DEFAULT_SITE_SETTINGS.address2,
      kakaoUrl: s.kakao_url || DEFAULT_SITE_SETTINGS.kakaoUrl,
      zaloUrl: '',
      facebookUrl: s.facebook_url || DEFAULT_SITE_SETTINGS.facebookUrl,
      messengerUrl: s.messenger_url || DEFAULT_SITE_SETTINGS.messengerUrl,
      tiktokUrl: s.tiktok_url || DEFAULT_SITE_SETTINGS.tiktokUrl,
      tiktokDisplay: s.tiktok_display || DEFAULT_SITE_SETTINGS.tiktokDisplay,
      socialTitle: 'VT AUTO — Xe cũ Hàn Quốc',
      socialDescription: 'Chuyên mua bán ô tô đã qua sử dụng uy tín tại Hàn Quốc',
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
    await apiPut('/api/website-settings', {
      office_address_1: String(mergedBranding.address1 || ''),
      office_address_2: String(mergedBranding.address2 || ''),
      phone_display: String(mergedBranding.phoneDisplay || ''),
      phone_raw: String(mergedBranding.phoneRaw || ''),
      kakao_url: String(mergedBranding.kakaoUrl || ''),
      tiktok_url: String(mergedBranding.tiktokUrl || ''),
      tiktok_display: String(mergedBranding.tiktokDisplay || ''),
      facebook_url: String(mergedBranding.facebookUrl || ''),
      messenger_url: String(mergedBranding.messengerUrl || ''),
    }, { timeoutMs: 20000 })
    return {
      ...site,
      name: resolvedName,
      branding: mergedBranding,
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
): Promise<string> {
  const mimeType =
    file.type === 'image/png' || file.type === 'image/jpeg' || file.type === 'image/webp'
      ? file.type
      : 'image/webp'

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
      ? { fileName: file.name, fileSize: file.size, mimeType }
      : { siteId, fileName: file.name, fileSize: file.size, mimeType }

  const presign = await apiPost<{ uploadUrl: string; key: string; publicUrl?: string }>(
    presignUrl,
    presignPayload,
    { timeoutMs: 15000 },
  )

  const uploadRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': mimeType },
    body: file,
  })
  if (!uploadRes.ok) {
    throw new Error(`Tải ảnh lên R2 thất bại (HTTP ${uploadRes.status})`)
  }

  const confirm = await apiPost<{ assetPath: string }>(
    confirmUrl,
    mode === 'partner' ? { key: presign.key } : { siteId, key: presign.key },
    { timeoutMs: 15000 },
  )
  return confirm.assetPath
}
