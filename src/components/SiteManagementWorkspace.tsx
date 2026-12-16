import { useCallback, useEffect, useRef, useState } from 'react'
import {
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
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react'
import { useAuthStore } from '../store/useAuthStore'
import WhiteLabelSitesEditor, { type WhiteLabelSite } from './WhiteLabelSitesEditor'
import WebsiteAnalyticsPanel from './WebsiteAnalyticsPanel'
import {
  createSitePreviewUrl,
  saveSiteBrandingFields,
  uploadSiteLogoToR2,
} from '../services/siteManagement.service'

export type SiteSection = 'overview' | 'contact' | 'account'
type PreviewDevice = 'mobile' | 'tablet' | 'desktop'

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

export interface SiteManagementWorkspaceProps {
  mode: 'admin' | 'partner'
  site: WhiteLabelSite
  isPrimaryVtAuto?: boolean
  embedded?: boolean
  themePrimary?: string
  themeSecondary?: string
  themeGradient?: string
  fallbackLogoUrl?: string
  onSiteUpdated?: (updated: WhiteLabelSite) => void
  onLogout?: () => void
  onDirtyChange?: (dirty: boolean) => void
}

export default function SiteManagementWorkspace({
  mode,
  site,
  isPrimaryVtAuto = false,
  embedded = false,
  themePrimary = '#2563eb',
  themeSecondary = '#0f172a',
  themeGradient,
  fallbackLogoUrl,
  onSiteUpdated,
  onLogout,
  onDirtyChange,
}: SiteManagementWorkspaceProps) {
  const currentUser = useAuthStore((s) => s.currentUser)

  const [section, setSection] = useState<SiteSection>('overview')
  const [brandIdentity, setBrandIdentity] = useState<BrandIdentityFormState>(() => brandIdentityFromSite(site))
  const [savingIdentity, setSavingIdentity] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [identityToast, setIdentityToast] = useState<string | null>(null)
  const [identityError, setIdentityError] = useState<string | null>(null)
  const [identityDirty, setIdentityDirty] = useState(false)

  const [contact, setContact] = useState<ContactFormState>(() => contactFromSite(site))
  const [savingContact, setSavingContact] = useState(false)
  const [contactToast, setContactToast] = useState<string | null>(null)
  const [contactError, setContactError] = useState<string | null>(null)
  const [contactDirty, setContactDirty] = useState(false)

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

  // Reset local state safely when switching between websites
  useEffect(() => {
    setBrandIdentity(brandIdentityFromSite(site))
    setContact(contactFromSite(site))
    setIdentityDirty(false)
    setContactDirty(false)
    setIdentityToast(null)
    setIdentityError(null)
    setContactToast(null)
    setContactError(null)
    setPreviewUrl(null)
    setPreviewReady(false)
    setPreviewError(null)
  }, [site.id])

  useEffect(() => {
    onDirtyChange?.(identityDirty || contactDirty)
  }, [identityDirty, contactDirty, onDirtyChange])

  const loadPreviewTokenUrl = useCallback(async () => {
    setPreviewLoading(true)
    setPreviewError(null)
    setPreviewReady(false)
    try {
      const url = await createSitePreviewUrl(mode, site, isPrimaryVtAuto)
      setPreviewUrl(url)
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Không thể khởi tạo phiên xem trước.')
    } finally {
      setPreviewLoading(false)
    }
  }, [mode, site, isPrimaryVtAuto])

  useEffect(() => {
    if (previewOpen && !previewUrl && !previewLoading) {
      void loadPreviewTokenUrl()
    }
  }, [previewOpen, previewUrl, previewLoading, loadPreviewTokenUrl])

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

  // Live-stream unsaved brand identity & contact changes to preview iframe
  useEffect(() => {
    if (!previewOpen || !previewReady || !iframeRef.current?.contentWindow) return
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

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingLogo(true)
    setIdentityError(null)
    try {
      const assetPath = await uploadSiteLogoToR2(mode, String(site.id), file)
      setBrandIdentity((prev) => ({ ...prev, logoUrl: assetPath }))
      setIdentityDirty(true)
      setIdentityToast('Đã tải logo lên R2 — bấm "Lưu nhận diện" để xuất bản.')
      setTimeout(() => setIdentityToast(null), 4000)
    } catch (err) {
      setIdentityError(err instanceof Error ? err.message : 'Tải logo thất bại.')
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleRemoveLogo = () => {
    setBrandIdentity((prev) => ({ ...prev, logoUrl: '' }))
    setIdentityDirty(true)
    setIdentityToast('Đã xóa logo khỏi bản nháp — bấm "Lưu nhận diện" để lưu.')
    setTimeout(() => setIdentityToast(null), 4000)
  }

  const handleSaveBrandIdentity = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingIdentity(true)
    setIdentityError(null)
    setIdentityToast(null)
    try {
      const trimmedName = brandIdentity.siteName.trim() || site.name
      const updated = await saveSiteBrandingFields(
        mode,
        site,
        {
          siteName: trimmedName,
          slogan: brandIdentity.slogan.trim(),
          logoUrl: brandIdentity.logoUrl.trim(),
          logoHeight: Math.min(96, Math.max(24, Math.round(brandIdentity.logoHeight))),
        },
        trimmedName,
      )
      setBrandIdentity(brandIdentityFromSite(updated))
      setIdentityDirty(false)
      onSiteUpdated?.(updated)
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
    setSavingContact(true)
    setContactError(null)
    setContactToast(null)
    try {
      const updated = await saveSiteBrandingFields(mode, site, { ...contact })
      setContact(contactFromSite(updated))
      setContactDirty(false)
      onSiteUpdated?.(updated)
      setContactToast('Đã lưu thông tin liên hệ & mạng xã hội')
      setTimeout(() => setContactToast(null), 3500)
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Lưu thông tin liên hệ thất bại')
    } finally {
      setSavingContact(false)
    }
  }

  const previewWidthClass =
    previewDevice === 'mobile'
      ? 'w-[390px] max-w-full'
      : previewDevice === 'tablet'
        ? 'w-[768px] max-w-full'
        : 'w-full'

  const analyticsEndpoint =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(String(site.id))}/analytics`
      : `/api/branding/analytics?siteKey=${encodeURIComponent(isPrimaryVtAuto ? 'vtauto' : String(site.id))}`

  const openWebsiteHref =
    mode === 'partner'
      ? '/'
      : site.origin || (isPrimaryVtAuto ? '/?mode=public&primary=1' : '/')

  return (
    <div className={embedded ? 'space-y-4' : 'min-h-screen bg-slate-50'}>
      <header
        className={
          embedded
            ? 'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs'
            : 'sticky top-0 z-30 border-b border-slate-200 bg-white'
        }
      >
        <div className="h-1 w-full" style={{ background: themeGradient || themePrimary }} />
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3">
            {brandIdentity.logoUrl || fallbackLogoUrl ? (
              <img
                src={brandIdentity.logoUrl || fallbackLogoUrl}
                alt={brandIdentity.siteName || site.name}
                style={{ height: `${Math.min(44, brandIdentity.logoHeight || 36)}px` }}
                className="max-w-[140px] object-contain"
              />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: themeSecondary }}
              >
                <Globe2 size={16} />
              </span>
            )}
            <div>
              <div className="text-sm font-extrabold text-slate-900">{brandIdentity.siteName || site.name}</div>
              <div className="text-[11px] text-slate-500">
                {site.origin || (mode === 'partner' ? window.location.origin : 'vtauto.kr')}
              </div>
            </div>
          </div>

          <nav aria-label="Điều hướng quản trị website" className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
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
              href={openWebsiteHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink size={13} />
              <span className="hidden sm:inline">Mở website</span>
            </a>
            {!embedded && onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <LogOut size={13} />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            )}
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
              : embedded
                ? ''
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

      <div className={embedded ? 'space-y-6' : 'mx-auto max-w-[1600px] space-y-6 p-4'}>
        {section === 'overview' && (
          <>
            {/* Brand Identity Card */}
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
                  style={{ backgroundColor: themePrimary }}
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
                        onChange={(e) => {
                          setBrandIdentity((prev) => ({ ...prev, siteName: e.target.value }))
                          setIdentityDirty(true)
                        }}
                        placeholder="Ví dụ: TUAN AUTO"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Slogan / Khẩu hiệu</label>
                      <input
                        type="text"
                        value={brandIdentity.slogan}
                        onChange={(e) => {
                          setBrandIdentity((prev) => ({ ...prev, slogan: e.target.value }))
                          setIdentityDirty(true)
                        }}
                        placeholder="Ví dụ: Xe cũ chất lượng tại Hàn Quốc"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <label htmlFor={`logo-size-slider-${site.id}`} className="font-semibold text-slate-700">
                        Kích thước hiển thị logo
                      </label>
                      <span className="font-mono font-bold text-slate-800">{brandIdentity.logoHeight}px</span>
                    </div>
                    <input
                      id={`logo-size-slider-${site.id}`}
                      type="range"
                      min={24}
                      max={96}
                      step={1}
                      value={brandIdentity.logoHeight}
                      onChange={(e) => {
                        setBrandIdentity((prev) => ({ ...prev, logoHeight: Number(e.target.value) }))
                        setIdentityDirty(true)
                      }}
                      className="w-full accent-blue-600"
                    />
                    <div className="mt-0.5 flex justify-between text-[10px] text-slate-400">
                      <span>Nhỏ (24px)</span>
                      <span>Tiêu chuẩn (48px)</span>
                      <span>Lớn (96px)</span>
                    </div>
                  </div>
                </div>

                {/* Logo Preview, Upload & Delete */}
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
                      <span>{uploadingLogo ? 'Đang tải...' : brandIdentity.logoUrl ? 'Thay logo (R2)' : 'Tải logo (R2)'}</span>
                    </button>
                    {brandIdentity.logoUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        title="Xóa logo"
                        className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </form>

            {/* Real First-Party Analytics Dashboard */}
            <WebsiteAnalyticsPanel
              key={`analytics-${site.id}`}
              endpointBase={analyticsEndpoint}
              title={`Thống kê hiệu suất — ${site.name}`}
            />
          </>
        )}

        {section === 'contact' && (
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
                style={{ backgroundColor: themePrimary }}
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
                    onChange={(e) => {
                      setContact((prev) => ({ ...prev, [f.key]: e.target.value }))
                      setContactDirty(true)
                    }}
                    placeholder={f.placeholder}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </form>
        )}

        {section === 'account' && (
          mode === 'admin' && !isPrimaryVtAuto ? (
            <WhiteLabelSitesEditor
              key={`partner-account-${site.id}`}
              embedded
              hideSiteList
              forcedSiteId={String(site.id)}
              initialTab="settings"
              onSiteUpdated={() => {
                onSiteUpdated?.(site)
              }}
            />
          ) : (
            <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">
                {isPrimaryVtAuto ? 'Tài khoản quản trị VT AUTO' : 'Thông tin tài khoản quản trị'}
              </h2>
              <dl className="divide-y divide-slate-100 text-xs">
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Họ tên</dt>
                  <dd className="font-semibold text-slate-900">{currentUser?.fullName || currentUser?.name}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Tài khoản / Email</dt>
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
              {isPrimaryVtAuto && (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  Web chính VT AUTO sử dụng hệ thống tài khoản Admin hiện tại, không tạo tài khoản đối tác riêng.
                </p>
              )}
              {!embedded && onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  <LogOut size={14} />
                  <span>Đăng xuất khỏi {site.name}</span>
                </button>
              )}
            </div>
          )
        )}
      </div>
    </div>
  )
}
