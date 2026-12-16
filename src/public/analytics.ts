import { getApiBaseUrl } from '../services/api.client'

export type PublicAnalyticsEventType =
  | 'page_view'
  | 'vehicle_view'
  | 'upcoming_vehicle_view'
  | 'contact_hotline'
  | 'contact_facebook'
  | 'contact_tiktok'
  | 'contact_messenger'
  | 'contact_zalo'
  | 'request_form_open'
  | 'request_submit'

export function contactEventForPlatform(platform: string): PublicAnalyticsEventType | null {
  switch (platform) {
    case 'phone':
    case 'hotline':
      return 'contact_hotline'
    case 'facebook':
      return 'contact_facebook'
    case 'tiktok':
      return 'contact_tiktok'
    case 'messenger':
      return 'contact_messenger'
    case 'zalo':
      return 'contact_zalo'
    default:
      return null
  }
}

const SESSION_KEY = 'vt_pub_sid'
const VISITOR_KEY = 'vt_pub_vid'

let lastDedupKey = ''
let lastDedupAt = 0

function randomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    // ignore
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function getSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY)
    if (existing && existing.length >= 8) return existing
    const next = randomId()
    window.sessionStorage.setItem(SESSION_KEY, next)
    return next
  } catch {
    return randomId()
  }
}

function getVisitorId(fallbackSessionId: string): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY)
    if (existing && existing.length >= 8) return existing
    const next = randomId()
    window.localStorage.setItem(VISITOR_KEY, next)
    return next
  } catch {
    return fallbackSessionId
  }
}

function detectDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop'
  const w = window.innerWidth
  if (w < 640) return 'mobile'
  if (w < 1024) return 'tablet'
  return 'desktop'
}

function extractReferrerHost(): string | null {
  try {
    if (!document.referrer) return null
    const refUrl = new URL(document.referrer)
    if (refUrl.origin === window.location.origin) return null
    return refUrl.hostname.slice(0, 120) || null
  } catch {
    return null
  }
}

function extractUtmParams(): { utmSource: string | null; utmMedium: string | null; utmCampaign: string | null } {
  try {
    const params = new URLSearchParams(window.location.search)
    return {
      utmSource: params.get('utm_source')?.trim().slice(0, 80) || null,
      utmMedium: params.get('utm_medium')?.trim().slice(0, 80) || null,
      utmCampaign: params.get('utm_campaign')?.trim().slice(0, 120) || null,
    }
  } catch {
    return { utmSource: null, utmMedium: null, utmCampaign: null }
  }
}

export function shouldTrackPublicAnalytics(isPreview?: boolean): boolean {
  if (typeof window === 'undefined') return false
  if (isPreview) return false
  if (window.self !== window.top) return false
  if (typeof navigator !== 'undefined' && navigator.webdriver) return false

  const host = window.location.hostname
  if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') return false

  const path = window.location.pathname || '/'
  if (path.startsWith('/admin') || path.startsWith('/pre-web') || path.startsWith('/login') || path.startsWith('/partner')) {
    return false
  }
  const params = new URLSearchParams(window.location.search)
  if (params.get('previewScope') || params.get('primary') === '1') return false

  return true
}

export function trackPublicEvent(
  eventType: PublicAnalyticsEventType,
  opts: {
    isPreview?: boolean
    pagePath?: string
    vehicleId?: string | null
    siteAttributionToken?: string
  } = {},
): void {
  try {
    if (!shouldTrackPublicAnalytics(opts.isPreview)) return

    const pagePath = (opts.pagePath || window.location.pathname || '/').slice(0, 240)
    const vehicleId = opts.vehicleId ? String(opts.vehicleId).slice(0, 80) : null

    if (eventType === 'page_view' || eventType === 'vehicle_view' || eventType === 'upcoming_vehicle_view') {
      const dedupKey = `${eventType}|${pagePath}|${vehicleId || ''}`
      const now = Date.now()
      if (dedupKey === lastDedupKey && now - lastDedupAt < 3000) return
      lastDedupKey = dedupKey
      lastDedupAt = now
    }

    const sessionId = getSessionId()
    const visitorId = getVisitorId(sessionId)
    const utm = extractUtmParams()
    const payload: Record<string, unknown> = {
      eventType,
      sessionId,
      visitorId,
      pagePath,
      vehicleId,
      referrerHost: extractReferrerHost(),
      utmSource: utm.utmSource,
      utmMedium: utm.utmMedium,
      utmCampaign: utm.utmCampaign,
      deviceType: detectDeviceType(),
    }
    if (opts.siteAttributionToken) {
      payload.siteAttributionToken = opts.siteAttributionToken
    }

    const endpoint = `${getApiBaseUrl()}/api/public/analytics/event`
    const body = JSON.stringify(payload)

    void fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {
      // Analytics failures must never interrupt public browsing
    })
  } catch {
    // Ignore silently
  }
}
