import { useEffect, useState } from 'react'
import { getApiBaseUrl } from '../services/api.client'
import { deriveThemeFromBranding, type PublicTheme } from '../public/themeUtils'

export interface DomainBrandingInfo {
  name: string
  slogan: string
  logoUrl: string
  faviconUrl: string
  theme: PublicTheme
}

export function useDomainBranding() {
  const [info, setInfo] = useState<DomainBrandingInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const origin = window.location.origin
    fetch(`${getApiBaseUrl()}/api/public/branding?origin=${encodeURIComponent(origin)}`, {
      cache: 'no-store',
      credentials: 'omit',
    })
      .then((r) => r.json())
      .then((res) => {
        if (!active) return
        if (!res?.ok || !res.data || !res.data.branding) {
          setError('Tên miền này chưa được cấu hình hoặc tạm ngưng hoạt động.')
          return
        }
        const b = res.data.branding as Record<string, unknown>
        const theme = deriveThemeFromBranding(b)
        const name = String(res.data.name || b.siteName || 'Website Admin')
        const slogan = typeof b.slogan === 'string' ? b.slogan : ''
        const logoUrl = typeof b.logoUrl === 'string' ? b.logoUrl : ''
        const faviconUrl = typeof b.faviconUrl === 'string' ? b.faviconUrl : ''
        setInfo({ name, slogan, logoUrl, faviconUrl, theme })
        document.title = `${name} — Quản trị Website`
      })
      .catch(() => {
        if (active) setError('Không thể tải thông tin website.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return { info, loading, error }
}
