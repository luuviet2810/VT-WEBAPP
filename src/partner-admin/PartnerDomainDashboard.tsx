import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Check,
  ExternalLink,
  Globe2,
  Loader2,
  LogOut,
  Paintbrush,
  Phone,
  Save,
  User,
} from 'lucide-react'
import { apiGet, apiPut } from '../services/api.client'
import { useAuthStore } from '../store/useAuthStore'
import type { WhiteLabelSite } from '../components/WhiteLabelSitesEditor'
import { buildBrandingSavePayload, extractBrandStateFromSite, extractDesignConfigFromSite } from '../modules/website-builder/services/builderApi'
import type { DomainBrandingInfo } from './useDomainBranding'

const WebsiteBuilderWorkspace = lazy(() => import('../modules/website-builder/editor/WebsiteBuilderWorkspace'))

type PartnerSection = 'builder' | 'contact' | 'account'

interface Props {
  branding: DomainBrandingInfo
}

interface ContactFormState {
  phoneDisplay: string
  phoneRaw: string
  address1: string
  address2: string
  kakaoUrl: string
  zaloUrl: string
  facebookUrl: string
  messengerUrl: string
  tiktokUrl: string
  tiktokDisplay: string
  socialTitle: string
  socialDescription: string
}

function contactFromSite(site: WhiteLabelSite): ContactFormState {
  const b = (site.branding || {}) as Record<string, unknown>
  const str = (k: string) => (typeof b[k] === 'string' ? (b[k] as string) : '')
  return {
    phoneDisplay: str('phoneDisplay'),
    phoneRaw: str('phoneRaw'),
    address1: str('address1'),
    address2: str('address2'),
    kakaoUrl: str('kakaoUrl'),
    zaloUrl: str('zaloUrl'),
    facebookUrl: str('facebookUrl'),
    messengerUrl: str('messengerUrl'),
    tiktokUrl: str('tiktokUrl'),
    tiktokDisplay: str('tiktokDisplay'),
    socialTitle: str('socialTitle'),
    socialDescription: str('socialDescription'),
  }
}

export default function PartnerDomainDashboard({ branding }: Props) {
  const navigate = useNavigate()
  const { currentUser, isAuthenticated, authLoading, logout } = useAuthStore()

  const [section, setSection] = useState<PartnerSection>('builder')
  const [site, setSite] = useState<WhiteLabelSite | null>(null)
  const [loadingSite, setLoadingSite] = useState(true)
  const [accessDenied, setAccessDenied] = useState<string | null>(null)

  const [contact, setContact] = useState<ContactFormState | null>(null)
  const [savingContact, setSavingContact] = useState(false)
  const [contactToast, setContactToast] = useState<string | null>(null)
  const [contactError, setContactError] = useState<string | null>(null)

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
      setContact(contactFromSite(rows[0]))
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

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!site || !contact) return
    setSavingContact(true)
    setContactError(null)
    setContactToast(null)
    try {
      const baseBrand = extractBrandStateFromSite(site)
      const baseDesign = extractDesignConfigFromSite(site)
      const fullBranding = {
        ...buildBrandingSavePayload(site, baseBrand, baseDesign),
        ...contact,
      }
      const siteAny = site as unknown as { updated_at?: string }
      const updated = await apiPut<WhiteLabelSite>(
        `/api/partner/sites/${encodeURIComponent(String(site.id))}/branding`,
        {
          siteName: site.name,
          branding: fullBranding,
          baseUpdatedAt: siteAny.updated_at || null,
          baseBranding: site.branding,
          baseName: site.name,
        },
        { timeoutMs: 20000 },
      )
      setSite(updated)
      setContact(contactFromSite(updated))
      setContactToast('Đã lưu thông tin liên hệ & mạng xã hội')
      setTimeout(() => setContactToast(null), 3500)
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Lưu thông tin liên hệ thất bại')
    } finally {
      setSavingContact(false)
    }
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
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="h-1 w-full" style={{ background: branding.theme.gradient || branding.theme.primary }} />
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3">
            {branding.logoUrl ? (
              <img src={branding.logoUrl} alt={site.name} className="h-8 max-w-[120px] object-contain" />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: branding.theme.secondary }}
              >
                <Globe2 size={16} />
              </span>
            )}
            <div>
              <div className="text-sm font-extrabold text-slate-900">{site.name}</div>
              <div className="text-[11px] text-slate-500">{site.origin || window.location.origin}</div>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: 'builder', label: 'Thiết kế website', icon: Paintbrush },
                { id: 'contact', label: 'Liên hệ & Mạng xã hội', icon: Phone },
                { id: 'account', label: 'Tài khoản', icon: User },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  section === id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink size={13} />
              <span className="hidden sm:inline">Xem trang web</span>
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut size={13} />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] p-4">
        {section === 'builder' && (
          <Suspense fallback={<div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Đang tải trình thiết kế website...</div>}>
            <WebsiteBuilderWorkspace
              mode="partner"
              initialSiteId={String(site.id)}
              originFilter={window.location.origin}
              hideSiteSwitcher={true}
            />
          </Suspense>
        )}

        {section === 'contact' && contact && (
          <form onSubmit={handleSaveContact} className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Thông tin liên hệ & Mạng xã hội</h2>
                <p className="text-xs text-slate-500">Hiển thị trên Header, Footer và nút Liên hệ của {site.name}.</p>
              </div>
              <button
                type="submit"
                disabled={savingContact}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50"
                style={{ backgroundColor: branding.theme.primary }}
              >
                {savingContact ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>{savingContact ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
              </button>
            </div>

            {contactError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{contactError}</div>
            )}
            {contactToast && (
              <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
                <Check size={14} />
                <span>{contactToast}</span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { key: 'phoneDisplay', label: 'Số điện thoại hiển thị', placeholder: '010-1234-5678' },
                { key: 'phoneRaw', label: 'Số điện thoại gọi nhanh (tel:)', placeholder: '01012345678' },
                { key: 'address1', label: 'Địa chỉ chi nhánh 1', placeholder: 'Địa chỉ showroom 1' },
                { key: 'address2', label: 'Địa chỉ chi nhánh 2', placeholder: 'Địa chỉ showroom 2' },
                { key: 'kakaoUrl', label: 'Link KakaoTalk', placeholder: 'https://open.kakao.com/...' },
                { key: 'zaloUrl', label: 'Link Zalo', placeholder: 'https://zalo.me/...' },
                { key: 'facebookUrl', label: 'Link Facebook', placeholder: 'https://facebook.com/...' },
                { key: 'messengerUrl', label: 'Link Messenger', placeholder: 'https://m.me/...' },
                { key: 'tiktokUrl', label: 'Link TikTok', placeholder: 'https://tiktok.com/@...' },
                { key: 'tiktokDisplay', label: 'Tên hiển thị TikTok', placeholder: '@ten_kenh' },
                { key: 'socialTitle', label: 'Tiêu đề chia sẻ SEO (OG Title)', placeholder: site.name },
                { key: 'socialDescription', label: 'Mô tả chia sẻ SEO', placeholder: 'Mua bán ô tô uy tín' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">{f.label}</label>
                  <input
                    type="text"
                    value={contact[f.key as keyof ContactFormState]}
                    onChange={(e) => setContact((prev) => (prev ? { ...prev, [f.key]: e.target.value } : prev))}
                    placeholder={f.placeholder}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </form>
        )}

        {section === 'account' && (
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Thông tin tài khoản quản trị</h2>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500">Họ tên</dt>
                <dd className="font-semibold text-slate-900">{currentUser?.fullName || currentUser?.name}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500">Email</dt>
                <dd className="font-semibold text-slate-900">{currentUser?.email}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500">Website quản lý</dt>
                <dd className="font-semibold text-slate-900">{site.name}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500">Tên miền</dt>
                <dd className="font-semibold text-slate-900">{site.origin || window.location.origin}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              <LogOut size={14} />
              <span>Đăng xuất khỏi {site.name}</span>
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
