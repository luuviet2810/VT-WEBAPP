import { createContext, useContext, useEffect, useState } from 'react'
import { getApiBaseUrl } from '../services/api.client'
import { DEFAULT_SITE_SETTINGS, SITE_CONFIG, type SiteSettings } from './contactConfig'
import legacyLogo from '../assets/logo-vtauto.png'

export type PublicTheme = {
  preset: 'default' | 'neon-sport'
  primary: string
  secondary: string
  accent: string
  pageBackground: string
  footerBackground: string
  text: string
  gradient: string
}

type Branding = { name: string; tagline: string; slogan: string; logoUrl: string; faviconUrl: string; primaryColor: string; theme: PublicTheme; socialTitle: string; socialDescription: string; socialImageUrl: string; siteAttributionToken?: string; isPreview?: boolean; settings: SiteSettings }
const BrandingContext = createContext<Branding | null>(null)

function text(value: unknown): string { return typeof value === 'string' ? value.trim() : '' }
const DEFAULT_THEME: PublicTheme = {
  preset: 'default', primary: '#1f59a8', secondary: '#14243e', accent: '#2684df',
  pageBackground: '#f5f8fc', footerBackground: '#14243e', text: '#0f172a',
  gradient: 'linear-gradient(135deg, #1f59a8, #2684df)',
}

function themeFromBranding(value: Record<string, unknown>): PublicTheme {
  const color = (key: string, fallback: string) => /^#[0-9a-f]{3,6}$/i.test(text(value[key])) ? text(value[key]) : fallback
  const preset = value.themePreset === 'neon-sport' ? 'neon-sport' : 'default'
  const neon = preset === 'neon-sport'
  return {
    preset,
    primary: color('primaryColor', neon ? '#06d6f2' : DEFAULT_THEME.primary),
    secondary: color('themeSecondaryColor', neon ? '#312e81' : DEFAULT_THEME.secondary),
    accent: color('themeAccentColor', neon ? '#8b5cf6' : DEFAULT_THEME.accent),
    pageBackground: color('themePageBackground', neon ? '#eef7ff' : DEFAULT_THEME.pageBackground),
    footerBackground: color('themeFooterBackground', neon ? '#111044' : DEFAULT_THEME.footerBackground),
    text: color('themeTextColor', neon ? '#101336' : DEFAULT_THEME.text),
    gradient: typeof value.themeGradient === 'string' && value.themeGradient.trim()
      ? value.themeGradient.trim()
      : neon ? 'linear-gradient(135deg, #06d6f2 0%, #2563eb 48%, #8b5cf6 100%)' : DEFAULT_THEME.gradient,
  }
}

function webUrl(value: unknown): string {
  try {
    const url = new URL(text(value))
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch { return '' }
}

export function SiteSettingsProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<Branding | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        let previewToken: string | null = null
        try { previewToken = sessionStorage.getItem('whiteLabelPreviewToken') } catch { /* Normal sites do not require browser storage. */ }
        const isPreview = previewToken !== null && new URLSearchParams(window.location.search).get('mode') === 'public'
        // Historical customer host plus an optional explicitly configured exact origin.
        // No other host inherits legacy identity or contact details.
        const configuredLegacyOrigin = (import.meta.env.VITE_LEGACY_PUBLIC_ORIGIN || '').trim()
        if (!isPreview && (window.location.origin === 'https://vtautocustomer.vercel.app' || (!!configuredLegacyOrigin && window.location.origin === configuredLegacyOrigin))) {
          let row: Record<string, unknown> = {}
          try {
            const response = await fetch(`${getApiBaseUrl()}/api/public/settings`, { signal: controller.signal, cache: 'no-store', credentials: 'omit' })
            const result = await response.json()
            if (response.ok && result?.ok && result.data) row = result.data
          } catch { if (controller.signal.aborted) return }
          const field = (key: string, alt: string, fallback: string) => text(row[key] ?? row[alt]) || fallback
          setBranding({
            name: SITE_CONFIG.name, tagline: SITE_CONFIG.tagline, slogan: SITE_CONFIG.slogan, logoUrl: legacyLogo,
            faviconUrl: '', primaryColor: '', theme: DEFAULT_THEME, socialTitle: '', socialDescription: '', socialImageUrl: '',
            isPreview: false,
            settings: {
              address1: field('office_address_1', 'address1', DEFAULT_SITE_SETTINGS.address1),
              address2: field('office_address_2', 'address2', DEFAULT_SITE_SETTINGS.address2),
              phoneDisplay: field('phone_display', 'phoneDisplay', DEFAULT_SITE_SETTINGS.phoneDisplay),
              phoneRaw: field('phone_raw', 'phoneRaw', DEFAULT_SITE_SETTINGS.phoneRaw),
              kakaoUrl: webUrl(row.kakao_url ?? row.kakaoUrl), tiktokUrl: webUrl(row.tiktok_url ?? row.tiktokUrl) || DEFAULT_SITE_SETTINGS.tiktokUrl,
              tiktokDisplay: field('tiktok_display', 'tiktokDisplay', DEFAULT_SITE_SETTINGS.tiktokDisplay),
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
        if (!response.ok || result?.ok !== true || !site || (isPreview ? site.preview !== true : site.enabled !== true || site.origin !== window.location.origin) || !text(site.name) || !site.branding || typeof site.branding !== 'object' || Array.isArray(site.branding)) throw new Error('Invalid branding')
        const b = site.branding
        const phoneRaw = text(b.phoneRaw ?? b.phone_raw)
        setBranding({
          name: text(b.siteName) || text(site.name), tagline: text(b.tagline), slogan: text(b.slogan), logoUrl: webUrl(b.logoUrl ?? b.logo_url),
          faviconUrl: webUrl(b.faviconUrl) || webUrl(b.logoUrl ?? b.logo_url), primaryColor: /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text(b.primaryColor)) ? text(b.primaryColor) : '',
          theme: themeFromBranding(b),
          socialTitle: text(b.socialTitle), socialDescription: text(b.socialDescription), socialImageUrl: webUrl(b.socialImageUrl),
          siteAttributionToken: !isPreview && typeof site.siteAttributionToken === 'string' ? site.siteAttributionToken : '',
          isPreview,
          settings: {
            address1: text(b.address1), address2: text(b.address2),
            phoneDisplay: text(b.phoneDisplay ?? b.phone_display),
            phoneRaw: /^\+?[0-9 ()-]+$/.test(phoneRaw) ? phoneRaw : '',
            kakaoUrl: webUrl(b.kakaoUrl ?? b.kakao_url), tiktokUrl: webUrl(b.tiktokUrl ?? b.tiktok_url),
            tiktokDisplay: text(b.tiktokDisplay ?? b.tiktok_display), facebookUrl: webUrl(b.facebookUrl ?? b.facebook_url),
            messengerUrl: webUrl(b.messengerUrl ?? b.messenger_url), zaloUrl: webUrl(b.zaloUrl ?? b.zalo_url),
            carRequestEnabled: isPreview || (site.enabled === true && site.carRequestEnabled !== false),
          },
        })
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    void load()
    return () => controller.abort()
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
