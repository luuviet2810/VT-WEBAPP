import { apiGet, apiPost, apiPut, getApiBaseUrl } from '../../../services/api.client'
import type { WhiteLabelSite } from '../../../components/WhiteLabelSitesEditor'
import {
  THEME_PRESETS,
  clampNumber,
  type BackgroundAttachmentMode,
  type BackgroundPositionMode,
  type BackgroundSizeMode,
  type ThemePresetId,
} from '../../../public/themeUtils'
import { normalizeDesignConfig } from '../utils/designConfig'
import type { WebsiteDesignConfig } from '../types/builder'

export interface BuilderBrandState {
  name: string
  tagline: string
  logoUrl: string
  logoHeight: number
  themePreset: ThemePresetId
  primaryColor: string
  secondaryColor: string
  accentColor: string
  pageBackground: string
  footerBackground: string
  bgHeaderUrl: string
  bgHeaderOpacity: number
  bgDesktopUrl: string
  bgMobileUrl: string
  bgFooterUrl: string
  bgOpacity: number
  bgSize: BackgroundSizeMode
  bgPosition: BackgroundPositionMode
  bgOverlayColor: string
  bgOverlayOpacity: number
  bgBlur: number
  bgAttachment: BackgroundAttachmentMode
  bgFooterOpacity: number
}

export interface BuilderSiteSummary {
  id: string
  brand_key: string
  name: string
  origin: string | null
  status: string
  isPrimaryVtAuto: boolean
  updated_at?: string
  raw: WhiteLabelSite
}

export interface DesignActivityLogEntry {
  id: string
  siteId: string
  siteName: string
  actor: string
  action: string
  summary: string
  timestamp: string
}

const HISTORY_STORAGE_KEY = 'vt:website-builder:history:v1'

export function extractBrandStateFromSite(site: WhiteLabelSite): BuilderBrandState {
  const b = (site.branding || {}) as Record<string, unknown>
  const presetId: ThemePresetId = b.themePreset === 'neon-sport' ? 'neon-sport' : 'default'
  const preset = THEME_PRESETS[presetId] || THEME_PRESETS.default

  return {
    name: site.name || '',
    tagline: typeof b.tagline === 'string' ? b.tagline : '',
    logoUrl: typeof b.logoUrl === 'string' ? b.logoUrl : '',
    logoHeight: typeof b.logoHeight === 'number' ? clampNumber(b.logoHeight, 24, 120, 44) : 44,
    themePreset: presetId,
    primaryColor: typeof b.primaryColor === 'string' && b.primaryColor ? b.primaryColor : preset.primary,
    secondaryColor: typeof b.secondaryColor === 'string' && b.secondaryColor ? b.secondaryColor : preset.secondary,
    accentColor: typeof b.accentColor === 'string' && b.accentColor ? b.accentColor : preset.accent,
    pageBackground: typeof b.pageBackground === 'string' && b.pageBackground ? b.pageBackground : preset.pageBackground,
    footerBackground: typeof b.footerBackground === 'string' && b.footerBackground ? b.footerBackground : preset.footerBackground,
    bgHeaderUrl: typeof b.bgHeaderUrl === 'string' ? b.bgHeaderUrl : '',
    bgHeaderOpacity: clampNumber(b.bgHeaderOpacity, 0, 100, 100),
    bgDesktopUrl: typeof b.bgDesktopUrl === 'string' ? b.bgDesktopUrl : '',
    bgMobileUrl: typeof b.bgMobileUrl === 'string' ? b.bgMobileUrl : '',
    bgFooterUrl: typeof b.bgFooterUrl === 'string' ? b.bgFooterUrl : '',
    bgOpacity: clampNumber(b.bgOpacity, 0, 100, 100),
    bgSize: b.bgSize === 'contain' || b.bgSize === 'auto' ? b.bgSize : 'cover',
    bgPosition:
      b.bgPosition === 'top' || b.bgPosition === 'bottom' || b.bgPosition === 'left' || b.bgPosition === 'right'
        ? b.bgPosition
        : 'center',
    bgOverlayColor: typeof b.bgOverlayColor === 'string' && b.bgOverlayColor ? b.bgOverlayColor : '#000000',
    bgOverlayOpacity: clampNumber(b.bgOverlayOpacity, 0, 100, 0),
    bgBlur: clampNumber(b.bgBlur, 0, 24, 0),
    bgAttachment: b.bgAttachment === 'fixed' ? 'fixed' : 'scroll',
    bgFooterOpacity: clampNumber(b.bgFooterOpacity, 0, 100, 100),
  }
}

export function extractDesignConfigFromSite(site: WhiteLabelSite): WebsiteDesignConfig {
  const b = (site.branding || {}) as Record<string, unknown>
  return normalizeDesignConfig(b.designConfig)
}

export function buildBrandingSavePayload(
  site: WhiteLabelSite,
  brand: BuilderBrandState,
  designConfig: WebsiteDesignConfig,
) {
  const prev = (site.branding || {}) as Record<string, unknown>
  return {
    ...prev,
    tagline: brand.tagline || null,
    logoUrl: brand.logoUrl || null,
    logoHeight: brand.logoHeight,
    themePreset: brand.themePreset,
    primaryColor: brand.primaryColor,
    secondaryColor: brand.secondaryColor,
    accentColor: brand.accentColor,
    pageBackground: brand.pageBackground,
    footerBackground: brand.footerBackground,
    bgHeaderUrl: brand.bgHeaderUrl || null,
    bgHeaderOpacity: brand.bgHeaderOpacity,
    bgDesktopUrl: brand.bgDesktopUrl || null,
    bgMobileUrl: brand.bgMobileUrl || null,
    bgFooterUrl: brand.bgFooterUrl || null,
    bgOpacity: brand.bgOpacity,
    bgSize: brand.bgSize,
    bgPosition: brand.bgPosition,
    bgOverlayColor: brand.bgOverlayColor,
    bgOverlayOpacity: brand.bgOverlayOpacity,
    bgBlur: brand.bgBlur,
    bgAttachment: brand.bgAttachment,
    bgFooterOpacity: brand.bgFooterOpacity,
    designConfig,
  }
}

export async function fetchBuilderSites(mode: 'admin' | 'partner'): Promise<BuilderSiteSummary[]> {
  const endpoint = mode === 'partner' ? '/api/partner/sites' : '/api/branding/sites'
  const list = await apiGet<WhiteLabelSite[]>(endpoint, { timeoutMs: 15000 })
  return (list || []).map((site) => ({
    id: String(site.id),
    brand_key: site.brand_key,
    name: site.name,
    origin: site.origin,
    status: site.status,
    isPrimaryVtAuto: site.brand_key === 'vtauto' || (site.origin || '').includes('vtauto'),
    updated_at: (site as unknown as { updated_at?: string }).updated_at,
    raw: site,
  }))
}

export async function saveBuilderSiteDesign(
  mode: 'admin' | 'partner',
  site: WhiteLabelSite,
  brand: BuilderBrandState,
  designConfig: WebsiteDesignConfig,
): Promise<WhiteLabelSite> {
  const branding = buildBrandingSavePayload(site, brand, designConfig)
  if (mode === 'partner') {
    return apiPut<WhiteLabelSite>(
      `/api/partner/sites/${encodeURIComponent(String(site.id))}/branding`,
      { name: brand.name || site.name, branding },
      { timeoutMs: 20000 },
    )
  }

  const siteAny = site as unknown as Record<string, unknown>
  return apiPut<WhiteLabelSite>(
    `/api/branding/sites/${encodeURIComponent(String(site.id))}`,
    {
      name: brand.name || site.name,
      origin: site.origin,
      status: site.status,
      brand_key: site.brand_key,
      branding,
      contact: siteAny.contact || {},
      settings: siteAny.settings || {},
    },
    { timeoutMs: 20000 },
  )
}

export async function createBuilderPreviewUrl(mode: 'admin' | 'partner', site: WhiteLabelSite): Promise<string> {
  const endpoint =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(String(site.id))}/preview-token`
      : `/api/preview/sites/${encodeURIComponent(String(site.id))}/token`

  const res = await apiPost<{ token: string }>(endpoint, {}, { timeoutMs: 15000 })
  const publicBase = site.origin || (typeof window !== 'undefined' ? window.location.origin : '')
  const normalizedBase = publicBase.replace(/\/$/, '')
  const apiBase = getApiBaseUrl()
  const params = new URLSearchParams({
    previewToken: res.token,
    siteId: String(site.id),
    builder: '1',
  })
  if (apiBase) params.set('apiBase', apiBase)
  return `${normalizedBase}/?${params.toString()}`
}

export async function uploadBuilderAsset(
  mode: 'admin' | 'partner',
  siteId: string,
  field: 'logoUrl' | 'bgHeaderUrl' | 'bgDesktopUrl' | 'bgMobileUrl' | 'bgFooterUrl',
  file: File,
): Promise<string> {
  const presignUrl =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(siteId)}/assets/presigned-upload`
      : '/api/branding-assets/presigned-upload'
  const confirmUrl =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(siteId)}/assets/confirm-upload`
      : '/api/branding-assets/confirm-upload'

  const presign = await apiPost<{ uploadUrl: string; key: string; publicUrl?: string }>(
    presignUrl,
    {
      siteId,
      field,
      fileName: file.name,
      contentType: file.type || 'image/webp',
      size: file.size,
    },
    { timeoutMs: 15000 },
  )

  const uploadRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type || 'image/webp' },
    body: file,
  })
  if (!uploadRes.ok) {
    throw new Error(`Tải ảnh lên thất bại (${uploadRes.status})`)
  }

  const confirmed = await apiPost<{ url: string }>(
    confirmUrl,
    { siteId, key: presign.key, field },
    { timeoutMs: 15000 },
  )
  return confirmed.url || presign.publicUrl || ''
}

export function getDesignHistoryLogs(siteId?: string): DesignActivityLogEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as DesignActivityLogEntry[]) : []
    if (!Array.isArray(parsed)) return []
    return siteId ? parsed.filter((e) => e.siteId === siteId) : parsed
  } catch {
    return []
  }
}

export function appendDesignHistoryLog(entry: Omit<DesignActivityLogEntry, 'id' | 'timestamp'>): DesignActivityLogEntry[] {
  const nextEntry: DesignActivityLogEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  }
  const existing = getDesignHistoryLogs()
  const updated = [nextEntry, ...existing].slice(0, 60)
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated))
  } catch {
    // ignore storage errors
  }
  return updated
}
