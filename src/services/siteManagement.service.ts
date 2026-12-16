import { apiGet, apiPost, apiPut } from '../services/api.client'
import type { WhiteLabelSite } from '../components/WhiteLabelSitesEditor'

export interface ManagedSiteSummary extends WhiteLabelSite {
  isPrimaryVtAuto?: boolean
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
