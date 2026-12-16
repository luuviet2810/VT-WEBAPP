import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, Loader2, LogOut } from 'lucide-react'
import { apiGet } from '../services/api.client'
import { useAuthStore } from '../store/useAuthStore'
import type { WhiteLabelSite } from '../components/WhiteLabelSitesEditor'
import SiteManagementWorkspace from '../components/SiteManagementWorkspace'
import type { DomainBrandingInfo } from './useDomainBranding'

interface Props {
  branding: DomainBrandingInfo
}

export default function PartnerDomainDashboard({ branding }: Props) {
  const navigate = useNavigate()
  const { currentUser, isAuthenticated, authLoading, logout } = useAuthStore()

  const [site, setSite] = useState<WhiteLabelSite | null>(null)
  const [loadingSite, setLoadingSite] = useState(true)
  const [accessDenied, setAccessDenied] = useState<string | null>(null)

  const loadDomainSite = useCallback(async () => {
    setLoadingSite(true)
    setAccessDenied(null)
    try {
      const rows = await apiGet<WhiteLabelSite[]>(
        `/api/partner/sites?origin=${encodeURIComponent(window.location.origin)}`,
        { timeoutMs: 15000 },
      )
      if (!rows || rows.length === 0) {
        setAccessDenied('Tài khoản của bạn không có quyền quản trị website này hoặc quyền đã bị thu hồi.')
        setSite(null)
        return
      }
      setSite(rows[0])
    } catch {
      setAccessDenied('Không thể xác minh quyền quản trị website.')
    } finally {
      setLoadingSite(false)
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!isAuthenticated || !currentUser) {
      navigate('/admin/login', { replace: true })
      return
    }
    void loadDomainSite()
  }, [authLoading, isAuthenticated, currentUser, navigate, loadDomainSite])

  const handleLogout = async () => {
    await logout()
    navigate('/admin/login', { replace: true })
  }

  if (authLoading || loadingSite) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 size={24} className="animate-spin text-slate-500" />
      </div>
    )
  }

  if (accessDenied || !site) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-lg">
          <AlertCircle size={32} className="mx-auto text-rose-500" />
          <h2 className="mt-3 text-base font-bold text-slate-900">Không có quyền truy cập</h2>
          <p className="mt-1 text-xs text-slate-500">{accessDenied || 'Quyền truy cập đã bị thu hồi.'}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
          >
            <LogOut size={14} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    )
  }

  return (
    <SiteManagementWorkspace
      key={site.id}
      mode="partner"
      site={site}
      themePrimary={branding.theme.primary}
      themeSecondary={branding.theme.secondary}
      themeGradient={branding.theme.gradient}
      fallbackLogoUrl={branding.logoUrl}
      onSiteUpdated={setSite}
      onLogout={handleLogout}
    />
  )
}
