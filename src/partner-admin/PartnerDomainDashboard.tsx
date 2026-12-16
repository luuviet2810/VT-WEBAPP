import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  BarChart3,
  Check,
  ExternalLink,
  Eye,
  Globe2,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Maximize2,
  Minimize2,
  Monitor,
  Phone,
  RefreshCw,
  Save,
  Smartphone,
  Tablet,
  Upload,
  User,
  X,
} from 'lucide-react'
import { apiGet, apiPut } from '../services/api.client'
import { useAuthStore } from '../store/useAuthStore'
import type { WhiteLabelSite } from '../components/WhiteLabelSitesEditor'
import WebsiteAnalyticsPanel from '../components/WebsiteAnalyticsPanel'
import {
  buildBrandingSavePayload,
  createBuilderPreviewUrl,
  extractBrandStateFromSite,
  extractDesignConfigFromSite,
  uploadBuilderAsset,
} from '../modules/website-builder/services/builderApi'
import type { DomainBrandingInfo } from './useDomainBranding'

type PartnerSection = 'overview' | 'contact' | 'account'
type PreviewDevice = 'mobile' | 'tablet' | 'desktop'

interface Props {
  branding: DomainBrandingInfo
}

interface BrandIdentityFormState {
  siteName: string
  slogan: string
  logoUrl: string
  logoHeight: number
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

function brandIdentityFromSite(site: WhiteLabelSite): BrandIdentityFormState {
  const b = (site.branding || {}) as Record<string, unknown>
  const rawHeight = typeof b.logoHeight === 'number' && Number.isFinite(b.logoHeight) ? b.logoHeight : 48
  return {
    siteName: (typeof b.siteName === 'string' && b.siteName) || site.name || '',
    slogan: typeof b.slogan === 'string' ? b.slogan : '',
    logoUrl: typeof b.logoUrl === 'string' ? b.logoUrl : '',
    logoHeight: Math.min(96, Math.max(24, rawHeight)),
  }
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

  const [section, setSection] = useState<PartnerSection>('overview')
  const [site, setSite] = useState<WhiteLabelSite | null>(null)
  const [loadingSite, setLoadingSite] = useState(true)
  const [accessDenied, setAccessDenied] = useState<string | null>(null)

  const [brandIdentity, setBrandIdentity] = useState<BrandIdentityFormState | null>(null)
  const [savingIdentity, setSavingIdentity] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [identityToast, setIdentityToast] = useState<string | null>(null)
  const [identityError, setIdentityError] = useState<string | null>(null)

  const [contact, setContact] = useState<ContactFormState | null>(null)
  const [savingContact, setSavingContact] = useState(false)
  const [contactToast, setContactToast] = useState<string | null>(null)
  const [contactError, setContactError] = useState<string | null>(null)

  // Always-available preview state (preserved across tab switches)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewFullscreen, setPreviewFullscreen] = useState(false)
  const [previewDevice, setPreviewDevice] = useState<PreviewDevice>('mobile')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewReady, setPreviewReady] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)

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
      setBrandIdentity(brandIdentityFromSite(rows[0]))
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

  const loadPreviewTokenUrl = useCallback(async () => {
    if (!site) return
    setPreviewLoading(true)
    setPreviewError(null)
    setPreviewReady(false)
    try {
      const url = await createBuilderPreviewUrl('partner', site)
      setPreviewUrl(url)
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Không thể khởi tạo phiên xem trước.')
    } finally {
      setPreviewLoading(false)
    }
  }, [site])

  useEffect(() => {
    if (previewOpen && site && !previewUrl && !previewLoading) {
      void loadPreviewTokenUrl()
    }
  }, [previewOpen, site, previewUrl, previewLoading, loadPreviewTokenUrl])

  // Listen for preview iframe ready & auth error events
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return
      const msg = event.data as { type?: string; status?: number } | null
      if (!msg || typeof msg !== 'object') return
      if (msg.type === 'vt:preview-ready') {
        setPreviewReady(true)
      } else if (msg.type === 'vt:preview-error' && (msg.status === 401 || msg.status === 403)) {
        void loadPreviewTokenUrl()
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [loadPreviewTokenUrl])

  // Live-stream unsaved brand identity & contact changes to the preview iframe
  useEffect(() => {
    if (!previewOpen || !previewReady || !iframeRef.current?.contentWindow || !brandIdentity || !contact) return
    iframeRef.current.contentWindow.postMessage(
      {
        type: 'vt:preview-branding',
        branding: {
          siteName: brandIdentity.siteName,
          slogan: brandIdentity.slogan,
          logoUrl: brandIdentity.logoUrl,
          logoHeight: brandIdentity.logoHeight,
          ...contact,
        },
      },
      window.location.origin,
    )
  }, [previewOpen, previewReady, brandIdentity, contact])

  const handleLogout = async () => {
    await logout()
    navigate('/admin/login', { replace: true })
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !site) return
    setUploadingLogo(true)
    setIdentityError(null)
    try {
      const assetPath = await uploadBuilderAsset('partner', String(site.id), 'logoUrl', file)
      setBrandIdentity((prev) => (prev ? { ...prev, logoUrl: assetPath } : prev))
      setIdentityToast('Đã tải logo lên R2 — bấm "Lưu nhận diện" để xuất bản.')
      setTimeout(() => setIdentityToast(null), 4000)
    } catch (err) {
      setIdentityError(err instanceof Error ? err.message : 'Tải logo thất bại.')
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleSaveBrandIdentity = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!site || !brandIdentity) return
    setSavingIdentity(true)
    setIdentityError(null)
    setIdentityToast(null)
    try {
      const baseBrand = extractBrandStateFromSite(site)
      const baseDesign = extractDesignConfigFromSite(site)
      const trimmedName = brandIdentity.siteName.trim() || site.name
      const mergedBranding = {
        ...buildBrandingSavePayload(site, baseBrand, baseDesign),
        siteName: trimmedName,
        slogan: brandIdentity.slogan.trim(),
        logoUrl: brandIdentity.logoUrl.trim(),
        logoHeight: Math.min(96, Math.max(24, Math.round(brandIdentity.logoHeight))),
      }
      const siteAny = site as unknown as { updated_at?: string }
      const updated = await apiPut<WhiteLabelSite>(
        `/api/partner/sites/${encodeURIComponent(String(site.id))}/branding`,
        {
          siteName: trimmedName,
          branding: mergedBranding,
          baseUpdatedAt: siteAny.updated_at || null,
          baseBranding: site.branding,
          baseName: site.name,
        },
        { timeoutMs: 20000 },
      )
      setSite(updated)
      setBrandIdentity(brandIdentityFromSite(updated))
      setIdentityToast('Đã lưu & xuất bản nhận diện thương hiệu')
      setTimeout(() => setIdentityToast(null), 3500)
    } catch (err) {
      setIdentityError(err instanceof Error ? err.message : 'Lưu nhận diện thương hiệu thất bại')
    } finally {
      setSavingIdentity(false)
    }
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

  const previewWidthClass =
    previewDevice === 'mobile'
      ? 'w-[390px] max-w-full'
      : previewDevice === 'tablet'
        ? 'w-[768px] max-w-full'
        : 'w-full'

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="h-1 w-full" style={{ background: branding.theme.gradient || branding.theme.primary }} />
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3">
            {brandIdentity?.logoUrl || branding.logoUrl ? (
              <img
                src={brandIdentity?.logoUrl || branding.logoUrl}
                alt={brandIdentity?.siteName || site.name}
                style={{ height: `${brandIdentity?.logoHeight || 36}px` }}
                className="max-h-12 max-w-[140px] object-contain"
              />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: branding.theme.secondary }}
              >
                <Globe2 size={16} />
              </span>
            )}
            <div>
              <div className="text-sm font-extrabold text-slate-900">{brandIdentity?.siteName || site.name}</div>
              <div className="text-[11px] text-slate-500">{site.origin || window.location.origin}</div>
            </div>
          </div>

          <nav aria-label="Điều hướng quản trị đối tác" className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: 'overview', label: 'Tổng quan', icon: BarChart3 },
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
            <button
              type="button"
              data-testid="partner-global-preview-btn"
              onClick={() => setPreviewOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                previewOpen
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Eye size={13} />
              <span>{previewOpen ? 'Đóng xem trước' : 'Xem trước'}</span>
            </button>
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink size={13} />
              <span className="hidden sm:inline">Mở website</span>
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

      {/* Always-available collapsible / fullscreen Preview Workspace */}
      {previewOpen && (
        <section
          data-testid="partner-preview-workspace"
          className={
            previewFullscreen
              ? 'fixed inset-0 z-50 flex flex-col bg-slate-100'
              : 'mx-auto max-w-[1600px] px-4 pt-4'
          }
        >
          <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800">Xem trước trực tiếp</span>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Không ghi nhận thống kê & thông báo
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center rounded-lg bg-slate-100 p-0.5">
                  {(
                    [
                      { id: 'mobile', label: 'Mobile', icon: Smartphone },
                      { id: 'tablet', label: 'Tablet', icon: Tablet },
                      { id: 'desktop', label: 'Desktop', icon: Monitor },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewDevice(id)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${
                        previewDevice === id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon size={12} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void loadPreviewTokenUrl()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw size={12} className={previewLoading ? 'animate-spin' : ''} />
                  <span>Làm mới</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewFullscreen((v) => !v)}
                  title={previewFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {previewFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewFullscreen(false)
                    setPreviewOpen(false)
                  }}
                  aria-label="Đóng xem trước"
                  className="inline-flex items-center rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className={`flex flex-1 justify-center bg-slate-100 p-3 ${previewFullscreen ? 'overflow-auto' : ''}`}>
              {previewError ? (
                <div className="my-auto rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
                  {previewError}
                </div>
              ) : previewLoading || !previewUrl ? (
                <div className="flex h-[480px] items-center justify-center text-xs text-slate-500">
                  <Loader2 size={18} className="mr-2 animate-spin" />
                  Đang khởi tạo bản xem trước an toàn...
                </div>
              ) : (
                <div
                  className={`${previewWidthClass} ${
                    previewFullscreen ? 'h-full min-h-[560px]' : 'h-[540px]'
                  } overflow-hidden rounded-xl border border-slate-300 bg-white shadow-lg transition-all`}
                >
                  <iframe
                    ref={iframeRef}
                    src={previewUrl}
                    title={`Xem trước ${site.name}`}
                    className="h-full w-full border-0"
                  />
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <main className="mx-auto max-w-[1600px] space-y-6 p-4">
        {section === 'overview' && (
          <>
            {/* Simple Brand Identity Section */}
            {brandIdentity && (
              <form
                onSubmit={handleSaveBrandIdentity}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Nhận diện thương hiệu</h2>
                    <p className="text-xs text-slate-500">
                      Cập nhật tên website, slogan và logo hiển thị mà không làm thay đổi giao diện tổng thể.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={savingIdentity}
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50"
                    style={{ backgroundColor: branding.theme.primary }}
                  >
                    {savingIdentity ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{savingIdentity ? 'Đang lưu...' : 'Lưu nhận diện'}</span>
                  </button>
                </div>

                {identityError && (
                  <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                    {identityError}
                  </div>
                )}
                {identityToast && (
                  <div className="mb-3 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
                    <Check size={14} />
                    <span>{identityToast}</span>
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-3 md:col-span-2">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Tên hiển thị website</label>
                        <input
                          type="text"
                          value={brandIdentity.siteName}
                          onChange={(e) =>
                            setBrandIdentity((prev) => (prev ? { ...prev, siteName: e.target.value } : prev))
                          }
                          placeholder="Ví dụ: TUAN AUTO"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Slogan / Khẩu hiệu</label>
                        <input
                          type="text"
                          value={brandIdentity.slogan}
                          onChange={(e) =>
                            setBrandIdentity((prev) => (prev ? { ...prev, slogan: e.target.value } : prev))
                          }
                          placeholder="Ví dụ: Xe cũ chất lượng tại Hàn Quốc"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <label htmlFor="partner-logo-size-slider" className="font-semibold text-slate-700">
                          Kích thước hiển thị logo
                        </label>
                        <span className="font-mono font-bold text-slate-800">{brandIdentity.logoHeight}px</span>
                      </div>
                      <input
                        id="partner-logo-size-slider"
                        type="range"
                        min={24}
                        max={96}
                        step={1}
                        value={brandIdentity.logoHeight}
                        onChange={(e) =>
                          setBrandIdentity((prev) =>
                            prev ? { ...prev, logoHeight: Number(e.target.value) } : prev,
                          )
                        }
                        className="w-full accent-blue-600"
                      />
                      <div className="mt-0.5 flex justify-between text-[10px] text-slate-400">
                        <span>Nhỏ (24px)</span>
                        <span>Tiêu chuẩn (48px)</span>
                        <span>Lớn (96px)</span>
                      </div>
                    </div>
                  </div>

                  {/* Logo Preview & Upload */}
                  <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex min-h-[88px] items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-white p-2">
                      {brandIdentity.logoUrl ? (
                        <img
                          src={brandIdentity.logoUrl}
                          alt="Logo preview"
                          style={{ height: `${brandIdentity.logoHeight}px` }}
                          className="max-w-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-400">
                          <ImageIcon size={20} />
                          <span className="text-[11px]">Chưa có logo</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center gap-2">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleLogoUpload}
                      />
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={() => logoInputRef.current?.click()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {uploadingLogo ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                        <span>{uploadingLogo ? 'Đang tải...' : 'Thay logo (R2)'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {/* Real First-Party Analytics Dashboard */}
            <WebsiteAnalyticsPanel
              endpointBase={`/api/partner/sites/${encodeURIComponent(String(site.id))}/analytics`}
              title={`Thống kê hiệu suất — ${site.name}`}
            />
          </>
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
          <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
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
