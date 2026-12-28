import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { getApiBaseUrl } from '../services/api.client'
import { DEFAULT_SITE_SETTINGS, SITE_CONFIG, type SiteSettings } from './contactConfig'
import { deriveThemeFromBranding, type PublicTheme } from './themeUtils'
import { isVtAutoV2Template, normalizeSiteCode, resolveSiteUiVersion, type UiVersionDefinition } from './uiVersionRegistry'
import { buildPartnerDefaultAboutConfig, buildPrimaryDefaultAboutConfig, normalizeAboutConfig, type AboutPageConfig } from './aboutConfig'
import { isPrimaryCustomerOrigin } from './primaryDomain'
import legacyLogo from '../assets/logo-vtauto.png'

export type { PublicTheme }

type Branding = { name: string; tagline: string; slogan: string; logoUrl: string; logoHeight?: number; faviconUrl: string; primaryColor: string; theme: PublicTheme; siteCode: string; uiVersion: UiVersionDefinition; autoUpdateUi: boolean; about: AboutPageConfig; socialTitle: string; socialDescription: string; socialImageUrl: string; bannerEnabled: boolean; bannerImages: string[]; siteAttributionToken?: string; isPreview?: boolean; settings: SiteSettings }
const BrandingContext = createContext<Branding | null>(null)
const MAX_PUBLIC_BANNER_IMAGES = 10

function text(value: unknown): string { return typeof value === 'string' ? value.trim() : '' }
const DEFAULT_THEME: PublicTheme = deriveThemeFromBranding({ themePreset: 'default' })

function bannerUrlList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const urls: string[] = []
  for (const item of raw) {
    const u = webUrl(item)
    if (u) urls.push(u)
    if (urls.length >= MAX_PUBLIC_BANNER_IMAGES) break
  }
  return urls
}

function brandingFromPayload(
  siteNameFallback: string,
  b: Record<string, unknown>,
  opts: { siteAttributionToken?: string; isPreview: boolean; carRequestEnabled: boolean; siteCode?: string; rawUiVersion?: unknown; autoUpdateUi?: boolean },
): Branding {
  const phoneRaw = text(b.phoneRaw ?? b.phone_raw)
  const siteCode = normalizeSiteCode(opts.siteCode, false)
  const autoUpdateUi = Boolean(opts.autoUpdateUi)
  const resolvedName = text(b.siteName) || siteNameFallback
  const resolvedUiVersion = resolveSiteUiVersion(opts.rawUiVersion, siteCode, false, autoUpdateUi)
  const rawAbout = b.aboutConfig ?? b.about_config
  const resolvedAbout =
    rawAbout && typeof rawAbout === 'object' && !Array.isArray(rawAbout)
      ? normalizeAboutConfig(rawAbout, webUrl, buildPartnerDefaultAboutConfig(resolvedName))
      : isVtAutoV2Template(resolvedUiVersion)
        ? buildPartnerDefaultAboutConfig(resolvedName)
        : { ...buildPartnerDefaultAboutConfig(resolvedName), enabled: false }
  return {
    name: resolvedName,
    tagline: text(b.tagline),
    slogan: text(b.slogan),
    logoUrl: webUrl(b.logoUrl ?? b.logo_url),
    logoHeight: typeof b.logoHeight === 'number' && Number.isFinite(b.logoHeight) ? b.logoHeight : undefined,
    faviconUrl: webUrl(b.faviconUrl) || webUrl(b.logoUrl ?? b.logo_url),
    primaryColor: /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text(b.primaryColor)) ? text(b.primaryColor) : '',
    theme: deriveThemeFromBranding(b),
    siteCode,
    uiVersion: resolvedUiVersion,
    autoUpdateUi,
    about: resolvedAbout,
    socialTitle: text(b.socialTitle),
    socialDescription: text(b.socialDescription),
    socialImageUrl: webUrl(b.socialImageUrl),
    bannerEnabled: b.bannerEnabled === true || b.banner_enabled === true,
    bannerImages: bannerUrlList(b.bannerImages ?? b.banner_images),
    siteAttributionToken: opts.siteAttributionToken || '',
    isPreview: opts.isPreview,
    settings: {
      address1: text(b.address1),
      address2: text(b.address2),
      phoneDisplay: text(b.phoneDisplay ?? b.phone_display),
      phoneRaw: /^\+?[0-9 ()-]+$/.test(phoneRaw) ? phoneRaw : '',
      kakaoUrl: webUrl(b.kakaoUrl ?? b.kakao_url),
      tiktokUrl: webUrl(b.tiktokUrl ?? b.tiktok_url),
      tiktokDisplay: webUrl(b.tiktokUrl ?? b.tiktok_url) ? text(b.tiktokDisplay ?? b.tiktok_display) : '',
      facebookUrl: webUrl(b.facebookUrl ?? b.facebook_url),
      messengerUrl: webUrl(b.messengerUrl ?? b.messenger_url),
      zaloUrl: webUrl(b.zaloUrl ?? b.zalo_url),
      carRequestEnabled: opts.carRequestEnabled,
    },
  }
}

function webUrl(value: unknown): string {
  const raw = text(value)
  if (!raw) return ''
  if (/^\/api\/branding-assets\//.test(raw)) {
    const base = getApiBaseUrl().replace(/\/+$/, '')
    return `${base}${raw}`
  }
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch { return '' }
}

export function SiteSettingsProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<Branding | null>(null)
  const [failed, setFailed] = useState(false)
  const rawBrandingRef = useRef<Record<string, unknown>>({})
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const searchParams = new URLSearchParams(window.location.search)
        const isPublicModeQuery = searchParams.get('mode') === 'public'
        const isPrimaryPreview = isPublicModeQuery && searchParams.get('primary') === '1'
        const previewScope = searchParams.get('previewScope') || ''
        const storageKey = previewScope ? `whiteLabelPreviewToken:${previewScope}` : 'whiteLabelPreviewToken'
        let previewToken: string | null = null
        if (isPublicModeQuery && !isPrimaryPreview) {
          previewToken = (window as unknown as { __vtPreviewToken?: string }).__vtPreviewToken || null
          if (!previewToken) {
            try { previewToken = sessionStorage.getItem(storageKey) } catch { /* Normal sites do not require browser storage. */ }
          }
        }
        const isPreview = previewToken !== null && isPublicModeQuery && !isPrimaryPreview
        // Historical customer host plus an optional explicitly configured exact origin.
        // No other host inherits legacy identity or contact details.
        const configuredLegacyOrigin = (import.meta.env.VITE_LEGACY_PUBLIC_ORIGIN || '').trim()
        if (!isPreview && (isPrimaryPreview || isPrimaryCustomerOrigin(window.location.origin) || (!!configuredLegacyOrigin && window.location.origin === configuredLegacyOrigin))) {
          let row: Record<string, unknown> = {}
          try {
            const response = await fetch(`${getApiBaseUrl()}/api/public/settings`, { signal: controller.signal, cache: 'no-store', credentials: 'omit' })
            const result = await response.json()
            if (response.ok && result?.ok && result.data) row = result.data
          } catch { if (controller.signal.aborted) return }
          const field = (key: string, alt: string, fallback: string) => text(row[key] ?? row[alt]) || fallback
          const rawLogoHeight = Number(row.logo_height ?? row.logoHeight)
          const siteName = field('site_name', 'siteName', SITE_CONFIG.name)
          const resolvedTitle = field('social_title', 'socialTitle', `${siteName} — Xe cũ tại Hàn Quốc`)
          const resolvedDesc = field(
            'social_description',
            'socialDescription',
            'Chuyên mua bán ô tô cũ tại Hàn Quốc. Đa dạng dòng xe, giá cả minh bạch, tư vấn tận tâm.',
          )
          const resolvedLogo = webUrl(row.logo_url ?? row.logoUrl) || legacyLogo
          const resolvedSocialImage = webUrl(row.social_image_url ?? row.socialImageUrl) || '/branding/dxehan-og.png'
          const resolvedFavicon = webUrl(row.favicon_url ?? row.faviconUrl) || '/branding/dxehan-icon.png'
          const primarySiteCode = normalizeSiteCode(text(row.site_code), true)
          const primaryAutoUpdate = row.auto_update_ui === true || row.autoUpdateUi === true
          const primaryUiVersion = resolveSiteUiVersion(row.ui_version ?? row.uiVersion, primarySiteCode, true, primaryAutoUpdate)
          document.title = resolvedTitle
          document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach(link => {
            link.href = resolvedFavicon
            link.type = 'image/png'
            link.removeAttribute('sizes')
          })
          setBranding({
            name: siteName,
            tagline: SITE_CONFIG.tagline,
            slogan: field('slogan', 'slogan', SITE_CONFIG.slogan),
            logoUrl: resolvedLogo,
            logoHeight: Number.isFinite(rawLogoHeight) && rawLogoHeight >= 24 && rawLogoHeight <= 96 ? rawLogoHeight : undefined,
            faviconUrl: resolvedFavicon,
            primaryColor: '',
            theme: DEFAULT_THEME,
            siteCode: primarySiteCode,
            uiVersion: primaryUiVersion,
            autoUpdateUi: primaryAutoUpdate,
            about: normalizeAboutConfig(row.about_config ?? row.aboutConfig, webUrl, buildPrimaryDefaultAboutConfig(siteName)),
            socialTitle: resolvedTitle,
            socialDescription: resolvedDesc,
            socialImageUrl: resolvedSocialImage,
            bannerEnabled: row.banner_enabled === true || row.bannerEnabled === true,
            bannerImages: bannerUrlList(row.banner_images ?? row.bannerImages),
            isPreview: isPrimaryPreview,
            settings: {
              address1: field('office_address_1', 'address1', DEFAULT_SITE_SETTINGS.address1),
              address2: field('office_address_2', 'address2', DEFAULT_SITE_SETTINGS.address2),
              phoneDisplay: field('phone_display', 'phoneDisplay', DEFAULT_SITE_SETTINGS.phoneDisplay),
              phoneRaw: field('phone_raw', 'phoneRaw', DEFAULT_SITE_SETTINGS.phoneRaw),
              kakaoUrl: webUrl(row.kakao_url ?? row.kakaoUrl), tiktokUrl: webUrl(row.tiktok_url ?? row.tiktokUrl),
              tiktokDisplay: webUrl(row.tiktok_url ?? row.tiktokUrl) ? text(row.tiktok_display ?? row.tiktokDisplay) : '',
              facebookUrl: webUrl(row.facebook_url ?? row.facebookUrl), messengerUrl: webUrl(row.messenger_url ?? row.messengerUrl),
              zaloUrl: webUrl(row.zalo_url ?? row.zaloUrl),
              carRequestEnabled: row.carRequestEnabled !== false && row.car_request_enabled !== false,
            },
          })
          return
        }
        document.title = 'Trang web'
        document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]').forEach(node => node.remove())
        const brandingPath = isPreview ? '/api/preview/branding' : `/api/public/branding?origin=${encodeURIComponent(window.location.origin)}`
        const response = await fetch(`${getApiBaseUrl()}${brandingPath}`, {
          signal: controller.signal, cache: 'no-store', credentials: 'omit',
          ...(isPreview ? { headers: { Authorization: `Bearer ${previewToken}` } } : {}),
        })
        const result = await response.json()
        const site = result?.data
        if (!response.ok || result?.ok !== true || !site || (isPreview ? site.preview !== true : site.enabled !== true || site.origin !== window.location.origin) || !text(site.name) || !site.branding || typeof site.branding !== 'object' || Array.isArray(site.branding)) {
          if (isPreview && window.parent !== window) {
            try {
              window.parent.postMessage({ type: 'vt:preview-error', status: response.status }, window.location.origin)
            } catch { /* ignore */ }
          }
          throw new Error('Invalid branding')
        }
        const b = site.branding
        rawBrandingRef.current = { ...(b as Record<string, unknown>) }
        const resolvedBranding = brandingFromPayload(text(site.name), b, {
          siteAttributionToken: !isPreview && typeof site.siteAttributionToken === 'string' ? site.siteAttributionToken : '',
          isPreview,
          carRequestEnabled: isPreview || (site.enabled === true && site.carRequestEnabled !== false),
          siteCode: text(site.brand_key) || text(site.id),
          rawUiVersion: site.uiVersion ?? site.ui_version,
          autoUpdateUi: Boolean(site.autoUpdateUi ?? site.auto_update_ui),
        })
        document.title = resolvedBranding.socialTitle || `${resolvedBranding.name} — Xe cũ tại Hàn Quốc`
        if (resolvedBranding.faviconUrl) {
          const iconLink = document.createElement('link')
          iconLink.rel = 'icon'
          iconLink.href = resolvedBranding.faviconUrl
          document.head.appendChild(iconLink)
        }
        setBranding(resolvedBranding)
        if (isPreview && window.parent !== window) {
          try {
            window.parent.postMessage({ type: 'vt:preview-ready' }, window.location.origin)
          } catch { /* ignore */ }
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    void load()

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const msg = event.data
      if (!msg || typeof msg !== 'object' || msg.type !== 'vt:preview-branding') return
      if (!msg.branding || typeof msg.branding !== 'object' || Array.isArray(msg.branding)) return
      const mergedRaw = {
        ...rawBrandingRef.current,
        ...(msg.branding as Record<string, unknown>),
      }
      rawBrandingRef.current = mergedRaw
      setBranding((prev) => {
        if (!prev?.isPreview) return prev
        return brandingFromPayload(prev.name, mergedRaw, {
          siteAttributionToken: prev.siteAttributionToken,
          isPreview: true,
          carRequestEnabled: prev.settings.carRequestEnabled !== false,
          siteCode: prev.siteCode,
          rawUiVersion: prev.uiVersion.id,
          autoUpdateUi: prev.autoUpdateUi,
        })
      })
    }
    window.addEventListener('message', onMessage)
    return () => {
      controller.abort()
      window.removeEventListener('message', onMessage)
    }
  }, [])
  if (!branding) return <main role={failed ? 'alert' : 'status'} className="p-8 text-center">{failed ? 'Trang web hiện không khả dụng.' : 'Đang tải…'}</main>
  return <BrandingContext.Provider value={branding}>{children}</BrandingContext.Provider>
}

export function useBranding(): Branding {
  const branding = useContext(BrandingContext)
  if (!branding) throw new Error('Missing branding provider')
  return branding
}
export function useSiteSettings(): SiteSettings { return useBranding().settings }

export function isAboutPageActive(branding: Pick<Branding, 'siteCode' | 'uiVersion' | 'about'>): boolean {
  return isVtAutoV2Template(branding.uiVersion) && branding.about.enabled
}

export function isInstallmentPageActive(branding: Pick<Branding, 'siteCode' | 'uiVersion'>): boolean {
  return isVtAutoV2Template(branding.uiVersion)
}

