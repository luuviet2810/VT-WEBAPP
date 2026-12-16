import { apiGet, apiPost, apiPut } from '../../../services/api.client'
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

export interface BrandingConflictItem {
  field: string
  serverValue: unknown
  clientValue: unknown
}

export class BrandingConflictError extends Error {
  constructor(
    message: string,
    public conflicts: BrandingConflictItem[],
    public serverSite: WhiteLabelSite,
  ) {
    super(message)
    this.name = 'BrandingConflictError'
  }
}

const HISTORY_STORAGE_KEY = 'vt:website-builder:history:v1'

export function extractBrandStateFromSite(site: WhiteLabelSite): BuilderBrandState {
  const b = (site.branding || {}) as Record<string, unknown>
  const presetId: ThemePresetId = b.themePreset === 'neon-sport' ? 'neon-sport' : 'default'
  const preset = THEME_PRESETS[presetId] || THEME_PRESETS.default

  const slogan = typeof b.slogan === 'string' && b.slogan ? b.slogan : typeof b.tagline === 'string' ? b.tagline : ''
  const secondary =
    typeof b.themeSecondaryColor === 'string' && b.themeSecondaryColor
      ? b.themeSecondaryColor
      : typeof b.secondaryColor === 'string' && b.secondaryColor
        ? b.secondaryColor
        : preset.secondary
  const accent =
    typeof b.themeAccentColor === 'string' && b.themeAccentColor
      ? b.themeAccentColor
      : typeof b.accentColor === 'string' && b.accentColor
        ? b.accentColor
        : preset.accent
  const pageBg =
    typeof b.themePageBackground === 'string' && b.themePageBackground
      ? b.themePageBackground
      : typeof b.pageBackground === 'string' && b.pageBackground
        ? b.pageBackground
        : preset.pageBackground
  const footerBg =
    typeof b.themeFooterBackground === 'string' && b.themeFooterBackground
      ? b.themeFooterBackground
      : typeof b.footerBackground === 'string' && b.footerBackground
        ? b.footerBackground
        : preset.footerBackground

  return {
    name: site.name || '',
    tagline: slogan,
    logoUrl: typeof b.logoUrl === 'string' ? b.logoUrl : '',
    logoHeight: typeof b.logoHeight === 'number' ? clampNumber(b.logoHeight, 24, 120, 44) : 44,
    themePreset: presetId,
    primaryColor: typeof b.primaryColor === 'string' && b.primaryColor ? b.primaryColor : preset.primary,
    secondaryColor: secondary,
    accentColor: accent,
    pageBackground: pageBg,
    footerBackground: footerBg,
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
    bgOverlayOpacity: clampNumber(b.bgOverlayOpacity, 0, 95, 0),
    bgBlur: clampNumber(b.bgBlur, 0, 16, 0),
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
  const clean: Record<string, unknown> = {
    ...prev,
    siteName: brand.name || site.name,
    slogan: brand.tagline || '',
    logoUrl: brand.logoUrl || '',
    themePreset: brand.themePreset,
    primaryColor: brand.primaryColor,
    themeSecondaryColor: brand.secondaryColor,
    themeAccentColor: brand.accentColor,
    themePageBackground: brand.pageBackground,
    themeFooterBackground: brand.footerBackground,
    bgHeaderUrl: brand.bgHeaderUrl || '',
    bgHeaderOpacity: clampNumber(brand.bgHeaderOpacity, 0, 100, 100),
    bgDesktopUrl: brand.bgDesktopUrl || '',
    bgMobileUrl: brand.bgMobileUrl || '',
    bgFooterUrl: brand.bgFooterUrl || '',
    bgOpacity: clampNumber(brand.bgOpacity, 0, 100, 100),
    bgSize: brand.bgSize,
    bgPosition: brand.bgPosition,
    bgOverlayColor: brand.bgOverlayColor,
    bgOverlayOpacity: clampNumber(brand.bgOverlayOpacity, 0, 95, 0),
    bgBlur: clampNumber(brand.bgBlur, 0, 16, 0),
    bgAttachment: brand.bgAttachment,
    bgFooterOpacity: clampNumber(brand.bgFooterOpacity, 0, 100, 100),
    designConfig,
  }
  // Remove legacy non-schema keys so strict Zod brandingSchema never rejects
  delete clean.logoHeight
  delete clean.secondaryColor
  delete clean.accentColor
  delete clean.pageBackground
  delete clean.footerBackground
  return clean
}

export async function fetchBuilderSites(
  mode: 'admin' | 'partner',
  originFilter?: string,
): Promise<BuilderSiteSummary[]> {
  const queryStr = mode === 'partner' && originFilter ? `?origin=${encodeURIComponent(originFilter)}` : ''
  const endpoint = mode === 'partner' ? `/api/partner/sites${queryStr}` : '/api/branding/sites'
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
  concurrency?: {
    baseUpdatedAt?: string
    baseBranding?: Record<string, unknown>
    baseName?: string
    forceOverwrite?: boolean
  },
): Promise<{ site: WhiteLabelSite; autoMergedFields: string[] }> {
  const branding = buildBrandingSavePayload(site, brand, designConfig)
  const siteAny = site as unknown as Record<string, unknown>
  const endpoint =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(String(site.id))}/branding`
      : `/api/branding/sites/${encodeURIComponent(String(site.id))}`

  const body =
    mode === 'partner'
      ? {
          siteName: brand.name || site.name,
          branding,
          baseUpdatedAt: concurrency?.baseUpdatedAt ?? (siteAny.updated_at as string | undefined) ?? null,
          baseBranding: concurrency?.baseBranding ?? (site.branding as Record<string, unknown>) ?? null,
          baseName: concurrency?.baseName ?? site.name,
          forceOverwrite: concurrency?.forceOverwrite ?? false,
        }
      : {
          name: brand.name || site.name,
          origin: site.origin,
          status: site.status,
          brand_key: site.brand_key,
          branding,
          baseUpdatedAt: concurrency?.baseUpdatedAt ?? (siteAny.updated_at as string | undefined) ?? null,
          baseBranding: concurrency?.baseBranding ?? (site.branding as Record<string, unknown>) ?? null,
          baseName: concurrency?.baseName ?? site.name,
          forceOverwrite: concurrency?.forceOverwrite ?? false,
        }

  try {
    const updated = await apiPut<WhiteLabelSite>(endpoint, body, { timeoutMs: 20000 })
    return { site: updated, autoMergedFields: [] }
  } catch (err: unknown) {
    const errAny = err as {
      statusCode?: number
      errorCode?: string
      details?: { error?: string; conflicts?: BrandingConflictItem[]; serverSite?: WhiteLabelSite; message?: string }
      message?: string
    }
    if (errAny?.statusCode === 409 && errAny?.errorCode === 'branding_conflict' && errAny.details?.serverSite) {
      throw new BrandingConflictError(
        errAny.details.message || errAny.message || 'Xung đột chỉnh sửa đồng thời.',
        errAny.details.conflicts || [],
        errAny.details.serverSite,
      )
    }
    throw err
  }
}

export async function createBuilderPreviewUrl(mode: 'admin' | 'partner', site: WhiteLabelSite): Promise<string> {
  const endpoint =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(String(site.id))}/preview-token`
      : `/api/preview/sites/${encodeURIComponent(String(site.id))}/token`

  const res = await apiPost<{ token: string }>(endpoint, undefined, { timeoutMs: 15000 })
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/?mode=public&previewScope=${encodeURIComponent(String(site.id))}#preview=${encodeURIComponent(res.token)}`
}

export async function uploadBuilderAsset(
  mode: 'admin' | 'partner',
  siteId: string,
  _field: 'logoUrl' | 'bgHeaderUrl' | 'bgDesktopUrl' | 'bgMobileUrl' | 'bgFooterUrl',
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
    throw new Error(`Tải ảnh lên thất bại (${uploadRes.status})`)
  }

  const confirmed = await apiPost<{ url: string }>(
    confirmUrl,
    { key: presign.key },
    { timeoutMs: 15000 },
  )
  return confirmed.url || presign.publicUrl || ''
}

export async function fetchSiteActivityHistory(
  mode: 'admin' | 'partner',
  siteId: string,
  siteName: string,
): Promise<DesignActivityLogEntry[]> {
  const endpoint =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(siteId)}/history`
      : `/api/branding/sites/${encodeURIComponent(siteId)}/history`
  try {
    const rows = await apiGet<Array<{
      id: string | number
      actor_email?: string | null
      action: string
      details?: { changes?: Array<{ field: string }>; siteName?: string } | null
      created_at: string
    }>>(endpoint, { timeoutMs: 12000 })
    return (rows || []).map((r) => {
      const changedFields = Array.isArray(r.details?.changes) ? r.details!.changes.map((c) => c.field).slice(0, 4).join(', ') : ''
      return {
        id: String(r.id),
        siteId,
        siteName: r.details?.siteName || siteName,
        actor: r.actor_email || 'Hệ thống',
        action: r.action,
        summary: changedFields ? `${r.action}: ${changedFields}` : r.action,
        timestamp: r.created_at,
      }
    })
  } catch {
    return getDesignHistoryLogs(siteId)
  }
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
