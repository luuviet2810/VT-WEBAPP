import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuthStore } from '../store/useAuthStore'
import PartnerAcceptInvite from '../pages/PartnerAcceptInvite'
import PartnerDomainDashboard from './PartnerDomainDashboard'
import PartnerDomainLogin from './PartnerDomainLogin'
import { useDomainBranding } from './useDomainBranding'

export default function PartnerDomainApp() {
  const initializeAuth = useAuthStore((s) => s.initializeAuth)
  const { info, loading, error } = useDomainBranding()

  useEffect(() => {
    void initializeAuth()
  }, [initializeAuth])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-400 border-t-transparent" />
      </div>
    )
  }

  if (error || !info) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center text-sm text-slate-600">
        {error || 'Website không khả dụng.'}
      </div>
    )
  }

  return (
    <Routes>
      <Route path="/admin/login" element={<PartnerDomainLogin branding={info} />} />
      <Route path="/admin/accept-invite" element={<PartnerAcceptInvite />} />
      <Route path="/partner/accept-invite" element={<PartnerAcceptInvite />} />
      <Route path="/admin" element={<PartnerDomainDashboard branding={info} />} />
      <Route path="/admin/*" element={<PartnerDomainDashboard branding={info} />} />
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  )
}
