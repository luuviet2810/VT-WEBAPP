import { useEffect, useRef, useState } from 'react'
import {
  BarChart3,
  Check,
  ExternalLink,
  FileText,
  Globe2,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Phone,
  RotateCcw,
  Save,
  Settings,
  Share2,
  Trash2,
  Upload,
  User,
} from 'lucide-react'
import { useAuthStore } from '../store/useAuthStore'
import { WebsiteManagersSection, type WhiteLabelSite } from './WhiteLabelSitesEditor'
import SiteAdminSettingsPanel from './SiteAdminSettingsPanel'
import SiteBannerManagerSection from './SiteBannerManagerSection'
import SiteAboutManagerPanel from './SiteAboutManagerPanel'
import SiteThemePalettePanel from './SiteThemePalettePanel'
import WebsiteAnalyticsPanel from './WebsiteAnalyticsPanel'
import { isVtAutoV2Template, normalizeSiteCode, resolveSiteUiVersion } from '../public/uiVersionRegistry'
import {
  saveSiteBrandingFields,
  uploadSiteLogoToR2,
  type ManagedSiteSummary,
} from '../services/siteManagement.service'

export type SiteSection = 'overview' | 'contact' | 'about' | 'account' | 'settings'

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
}

interface SocialShareFormState {
  socialTitle: string
  socialDescription: string
  socialImageUrl: string
  faviconUrl: string
}

const DEFAULT_SOCIAL_DESCRIPTION =
  'Chuyên mua bán ô tô cũ tại Hàn Quốc. Đa dạng dòng xe, giá cả minh bạch, tư vấn tận tâm.'

function defaultSocialFromBrand(siteName: string, _slogan: string, logoUrl: string): SocialShareFormState {
  const cleanName = (siteName || 'DXEHAN').trim() || 'DXEHAN'
  return {
    socialTitle: `${cleanName} — Xe cũ tại Hàn Quốc`,
    socialDescription: DEFAULT_SOCIAL_DESCRIPTION,
    socialImageUrl: logoUrl || '',
    faviconUrl: logoUrl || '',
  }
}

function socialShareFromSite(site: WhiteLabelSite): SocialShareFormState {
  const b = (site.branding || {}) as Record<string, unknown>
  const str = (k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim() : '')
  const siteName = str('siteName') || site.name || 'DXEHAN'
  return {
    socialTitle: str('socialTitle') || `${siteName} — Xe cũ tại Hàn Quốc`,
    socialDescription: str('socialDescription') || DEFAULT_SOCIAL_DESCRIPTION,
    socialImageUrl: str('socialImageUrl'),
    faviconUrl: str('faviconUrl'),
  }
}

function brandIdentityFromSite(site: WhiteLabelSite): BrandIdentityFormState {
  const b = (site.branding || {}) as Record<string, unknown>
  const parsedHeight = typeof b.logoHeight === 'number' ? b.logoHeight : Number(b.logoHeight)
  const rawHeight = Number.isFinite(parsedHeight) ? parsedHeight : 48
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
    tiktokDisplay: str('tiktokUrl').trim() ? str('tiktokDisplay') : '',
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
  const changedContactFields = useRef(new Set<keyof ContactFormState>())

  const [socialShare, setSocialShare] = useState<SocialShareFormState>(() => socialShareFromSite(site))
  const [savingSocial, setSavingSocial] = useState(false)
  const [uploadingSocialAsset, setUploadingSocialAsset] = useState<'socialImageUrl' | 'faviconUrl' | null>(null)
  const [socialToast, setSocialToast] = useState<string | null>(null)
  const [socialError, setSocialError] = useState<string | null>(null)
  const [socialDirty, setSocialDirty] = useState(false)
  const [bannerDirty, setBannerDirty] = useState(false)
  const [aboutDirty, setAboutDirty] = useState(false)
  const [paletteDirty, setPaletteDirty] = useState(false)

  const logoInputRef = useRef<HTMLInputElement>(null)
  const socialImageInputRef = useRef<HTMLInputElement>(null)
  const faviconInputRef = useRef<HTMLInputElement>(null)
  const activeSiteIdRef = useRef(String(site.id))
  const uploadAbortRef = useRef<AbortController | null>(null)
  const socialUploadAbortRef = useRef<AbortController | null>(null)

  const resolvedSiteCode = normalizeSiteCode(site.brand_key, isPrimaryVtAuto)
  const resolvedSiteUi = resolveSiteUiVersion(
    site.ui_version,
    resolvedSiteCode,
    isPrimaryVtAuto,
    Boolean(site.auto_update_ui),
  )
  const showAdminSettingsTab = mode === 'admin'
  const showAboutTab = isVtAutoV2Template(resolvedSiteUi)

  useEffect(() => {
    activeSiteIdRef.current = String(site.id)
    uploadAbortRef.current?.abort()
    uploadAbortRef.current = null
    socialUploadAbortRef.current?.abort()
    socialUploadAbortRef.current = null
    setUploadingLogo(false)
    setUploadingSocialAsset(null)
    setBrandIdentity(brandIdentityFromSite(site))
    setContact(contactFromSite(site))
    setSocialShare(socialShareFromSite(site))
    setIdentityDirty(false)
    setContactDirty(false)
    changedContactFields.current.clear()
    setSocialDirty(false)
    setBannerDirty(false)
    setAboutDirty(false)
    setPaletteDirty(false)
    setIdentityToast(null)
    setIdentityError(null)
    setContactToast(null)
    setContactError(null)
    setSocialToast(null)
    setSocialError(null)
  }, [site.id])

  useEffect(() => {
    if (section === 'settings' && !showAdminSettingsTab) {
      setSection('overview')
    }
    if (section === 'about' && !showAboutTab) {
      setSection('overview')
    }
  }, [section, showAdminSettingsTab, showAboutTab])

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort()
      socialUploadAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    onDirtyChange?.(identityDirty || contactDirty || socialDirty || bannerDirty || aboutDirty || paletteDirty)
  }, [identityDirty, contactDirty, socialDirty, bannerDirty, aboutDirty, paletteDirty, onDirtyChange])

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const targetSiteId = String(site.id)
    uploadAbortRef.current?.abort()
    const controller = new AbortController()
    uploadAbortRef.current = controller

    setUploadingLogo(true)
    setIdentityError(null)
    setIdentityToast(null)
    try {
      const assetUrl = await uploadSiteLogoToR2(mode, targetSiteId, file, controller.signal)
      if (activeSiteIdRef.current !== targetSiteId || controller.signal.aborted) {
        return
      }
      setBrandIdentity((prev) => ({ ...prev, logoUrl: assetUrl }))
      setIdentityDirty(true)
      setIdentityToast('Đã tải logo lên R2 — bấm "Lưu nhận diện" để xuất bản.')
      setTimeout(() => setIdentityToast(null), 4000)
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode === 'aborted' || controller.signal.aborted) {
        return
      }
      if (activeSiteIdRef.current !== targetSiteId) {
        return
      }
      setIdentityError(err instanceof Error ? err.message : 'Tải logo thất bại.')
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null
      }
      if (activeSiteIdRef.current === targetSiteId) {
        setUploadingLogo(false)
      }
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
    if (uploadingLogo) return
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
      const patch = Object.fromEntries([...changedContactFields.current].map(key => [key, contact[key].trim()]))
      if (Object.keys(patch).length === 0) return
      const updated = await saveSiteBrandingFields(mode, site, patch)
      setContact(contactFromSite(updated))
      setContactDirty(false)
      changedContactFields.current.clear()
      onSiteUpdated?.(updated)
      setContactToast('Đã lưu thông tin liên hệ & mạng xã hội')
      setTimeout(() => setContactToast(null), 3500)
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Lưu thông tin liên hệ thất bại')
    } finally {
      setSavingContact(false)
    }
  }

  const handleSocialAssetUpload = async (field: 'socialImageUrl' | 'faviconUrl', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const targetSiteId = String(site.id)
    socialUploadAbortRef.current?.abort()
    const controller = new AbortController()
    socialUploadAbortRef.current = controller

    setUploadingSocialAsset(field)
    setSocialError(null)
    setSocialToast(null)
    try {
      const assetUrl = await uploadSiteLogoToR2(mode, targetSiteId, file, controller.signal)
      if (activeSiteIdRef.current !== targetSiteId || controller.signal.aborted) return
      setSocialShare((prev) => ({ ...prev, [field]: assetUrl }))
      setSocialDirty(true)
      setSocialToast('Đã tải ảnh lên R2 — bấm "Lưu liên kết chia sẻ" để xuất bản.')
      setTimeout(() => setSocialToast(null), 4000)
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode === 'aborted' || controller.signal.aborted) return
      if (activeSiteIdRef.current !== targetSiteId) return
      setSocialError(err instanceof Error ? err.message : 'Tải ảnh thất bại.')
    } finally {
      if (socialUploadAbortRef.current === controller) socialUploadAbortRef.current = null
      if (activeSiteIdRef.current === targetSiteId) setUploadingSocialAsset(null)
    }
  }

  const handleResetSocialDefaults = () => {
    const defaults = defaultSocialFromBrand(brandIdentity.siteName || site.name, brandIdentity.slogan, brandIdentity.logoUrl)
    setSocialShare(defaults)
    setSocialDirty(true)
    setSocialError(null)
    setSocialToast('Đã khôi phục mặc định theo tên & logo website — bấm "Lưu liên kết chia sẻ" để áp dụng.')
    setTimeout(() => setSocialToast(null), 4000)
  }

  const handleSaveSocialShare = async (e: React.FormEvent) => {
    e.preventDefault()
    if (uploadingSocialAsset) return
    setSavingSocial(true)
    setSocialError(null)
    setSocialToast(null)
    try {
      const updated = await saveSiteBrandingFields(mode, site, {
        socialTitle: socialShare.socialTitle.trim(),
        socialDescription: socialShare.socialDescription.trim(),
        socialImageUrl: socialShare.socialImageUrl.trim(),
        faviconUrl: socialShare.faviconUrl.trim(),
      })
      setSocialShare(socialShareFromSite(updated))
      setSocialDirty(false)
      onSiteUpdated?.(updated)
      setSocialToast('Đã lưu & cập nhật metadata chia sẻ liên kết')
      setTimeout(() => setSocialToast(null), 3500)
    } catch (err) {
      setSocialError(err instanceof Error ? err.message : 'Lưu liên kết chia sẻ thất bại')
    } finally {
      setSavingSocial(false)
    }
  }

  const analyticsEndpoint =
    mode === 'partner'
      ? `/api/partner/sites/${encodeURIComponent(String(site.id))}/analytics`
      : `/api/branding/analytics?siteKey=${encodeURIComponent(isPrimaryVtAuto ? 'vtauto' : String(site.id))}`

  const openWebsiteHref =
    mode === 'partner'
      ? '/'
      : site.origin || (isPrimaryVtAuto ? '/?mode=public&primary=1' : '/')

  const navItems: Array<{ id: SiteSection; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'Tổng quan', icon: BarChart3 },
    { id: 'contact', label: 'Liên hệ & Mạng xã hội', icon: Phone },
    ...(showAboutTab ? [{ id: 'about' as const, label: 'Giới thiệu', icon: FileText }] : []),
    { id: 'account', label: 'Tài khoản', icon: User },
    ...(showAdminSettingsTab ? [{ id: 'settings' as const, label: 'Cài đặt', icon: Settings }] : []),
  ]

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

          <nav aria-label="Điều hướng quản trị website" className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            {navItems.map(({ id, label, icon: Icon }) => (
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
              href={openWebsiteHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink size={13} />
              <span>Mở website</span>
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

      <div className={embedded ? 'space-y-6' : 'mx-auto max-w-[1600px] space-y-6 p-4'}>
        {section === 'overview' && (
          <>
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
                  disabled={savingIdentity || uploadingLogo}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50"
                  style={{ backgroundColor: themePrimary }}
                >
                  {savingIdentity ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{uploadingLogo ? 'Đang tải logo...' : savingIdentity ? 'Đang lưu...' : 'Lưu nhận diện'}</span>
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

            <form
              onSubmit={handleSaveSocialShare}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Share2 size={16} className="text-slate-700" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Cá nhân hóa liên kết chia sẻ</h2>
                    <p className="text-xs text-slate-500">
                      Tùy chỉnh tiêu đề, mô tả, ảnh xem trước và favicon khi chia sẻ liên kết trên Facebook, Zalo, KakaoTalk.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetSocialDefaults}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw size={13} />
                    <span>Khôi phục mặc định</span>
                  </button>
                  <button
                    type="submit"
                    disabled={savingSocial || uploadingSocialAsset !== null}
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50"
                    style={{ backgroundColor: themePrimary }}
                  >
                    {savingSocial ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{uploadingSocialAsset ? 'Đang tải ảnh...' : savingSocial ? 'Đang lưu...' : 'Lưu liên kết chia sẻ'}</span>
                  </button>
                </div>
              </div>

              {socialError && (
                <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {socialError}
                </div>
              )}
              {socialToast && (
                <div className="mb-3 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
                  <Check size={14} />
                  <span>{socialToast}</span>
                </div>
              )}

              <div className="grid gap-5 lg:grid-cols-5">
                <div className="space-y-3 lg:col-span-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tiêu đề liên kết (SEO Title)</label>
                    <input
                      type="text"
                      value={socialShare.socialTitle}
                      onChange={(e) => {
                        setSocialShare((prev) => ({ ...prev, socialTitle: e.target.value }))
                        setSocialDirty(true)
                      }}
                      placeholder={`${brandIdentity.siteName || site.name} — Xe cũ tại Hàn Quốc`}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả website (SEO Description)</label>
                    <textarea
                      rows={2}
                      value={socialShare.socialDescription}
                      onChange={(e) => {
                        setSocialShare((prev) => ({ ...prev, socialDescription: e.target.value }))
                        setSocialDirty(true)
                      }}
                      placeholder={DEFAULT_SOCIAL_DESCRIPTION}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">Ảnh đại diện liên kết (OG Image)</span>
                        {socialShare.socialImageUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setSocialShare((prev) => ({ ...prev, socialImageUrl: '' }))
                              setSocialDirty(true)
                            }}
                            className="text-[11px] font-semibold text-rose-600 hover:underline"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                      <input
                        ref={socialImageInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleSocialAssetUpload('socialImageUrl', e)}
                      />
                      <button
                        type="button"
                        disabled={uploadingSocialAsset !== null}
                        onClick={() => socialImageInputRef.current?.click()}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {uploadingSocialAsset === 'socialImageUrl' ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                        <span>{uploadingSocialAsset === 'socialImageUrl' ? 'Đang tải...' : socialShare.socialImageUrl ? 'Đổi ảnh chia sẻ (R2)' : 'Tải ảnh chia sẻ (R2)'}</span>
                      </button>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">Favicon (Biểu tượng tab)</span>
                        {socialShare.faviconUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setSocialShare((prev) => ({ ...prev, faviconUrl: '' }))
                              setSocialDirty(true)
                            }}
                            className="text-[11px] font-semibold text-rose-600 hover:underline"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {socialShare.faviconUrl && (
                          <img src={socialShare.faviconUrl} alt="Favicon" className="h-7 w-7 rounded border border-slate-200 bg-white object-contain p-0.5" />
                        )}
                        <input
                          ref={faviconInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => handleSocialAssetUpload('faviconUrl', e)}
                        />
                        <button
                          type="button"
                          disabled={uploadingSocialAsset !== null}
                          onClick={() => faviconInputRef.current?.click()}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {uploadingSocialAsset === 'faviconUrl' ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                          <span>{uploadingSocialAsset === 'faviconUrl' ? 'Đang tải...' : socialShare.faviconUrl ? 'Đổi favicon (R2)' : 'Tải favicon (R2)'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <div className="mb-1.5 text-xs font-semibold text-slate-700">Xem trước thẻ chia sẻ</div>
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    <div className="flex h-36 items-center justify-center overflow-hidden bg-slate-100">
                      {socialShare.socialImageUrl || brandIdentity.logoUrl ? (
                        <img
                          src={socialShare.socialImageUrl || brandIdentity.logoUrl}
                          alt="Social preview"
                          className="h-full w-full object-contain bg-white p-3"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-400">
                          <ImageIcon size={24} />
                          <span className="text-[11px]">Chưa có ảnh chia sẻ</span>
                        </div>
                      )}
                    </div>
                    <div className="border-t border-slate-200 bg-white p-3">
                      <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {(site.origin || 'https://vtautocustomer.vercel.app').replace(/^https?:\/\//, '')}
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-xs font-bold text-slate-900">
                        {socialShare.socialTitle || `${brandIdentity.siteName || site.name} — Xe cũ tại Hàn Quốc`}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                        {socialShare.socialDescription || DEFAULT_SOCIAL_DESCRIPTION}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </form>

            {!isPrimaryVtAuto && (
              <SiteThemePalettePanel
                key={`palette-${site.id}`}
                mode={mode}
                site={site}
                isPrimaryVtAuto={isPrimaryVtAuto}
                onSiteUpdated={(updated) => onSiteUpdated?.(updated)}
                onDirtyChange={setPaletteDirty}
              />
            )}

            <SiteBannerManagerSection
              key={`banner-${site.id}`}
              mode={mode}
              site={site}
              themePrimary={themePrimary}
              onSiteUpdated={(updated) => onSiteUpdated?.(updated)}
              onDirtyChange={setBannerDirty}
            />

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
                <p className="text-xs text-slate-500">Hiển thị trên Header, Footer và nút Liên hệ của {site.name}. Để trống link và lưu để ẩn kênh liên hệ.</p>
              </div>
              <button
                type="submit"
                disabled={savingContact || !contactDirty}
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
              ].map((f) => (
                <div key={f.key}>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">{f.label}</label>
                  <input
                    type="text"
                    value={contact[f.key as keyof ContactFormState]}
                    onChange={(e) => {
                      const key = f.key as keyof ContactFormState
                      const value = e.target.value
                      changedContactFields.current.add(key)
                      if (key === 'tiktokUrl' && !value.trim()) changedContactFields.current.add('tiktokDisplay')
                      setContact((prev) => ({ ...prev, [key]: value, ...(key === 'tiktokUrl' && !value.trim() ? { tiktokDisplay: '' } : {}) }))
                      setContactDirty(true)
                    }}
                    placeholder={f.placeholder}
                    disabled={f.key === 'tiktokDisplay' && !contact.tiktokUrl.trim()}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none disabled:opacity-50"
                  />
                </div>
              ))}
            </div>
          </form>
        )}

        {section === 'account' && (
          mode === 'admin' && !isPrimaryVtAuto ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <WebsiteManagersSection key={`managers-${site.id}`} siteId={String(site.id)} />
            </div>
          ) : (
            <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">
                {isPrimaryVtAuto ? `Tài khoản quản trị ${site.name}` : 'Thông tin tài khoản quản trị'}
              </h2>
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
              {isPrimaryVtAuto && (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  Web chính {site.name} sử dụng hệ thống tài khoản Admin hiện tại, không tạo tài khoản đối tác riêng.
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

        {section === 'about' && showAboutTab && (
          <SiteAboutManagerPanel
            key={`about-${site.id}`}
            mode={mode}
            site={site as ManagedSiteSummary}
            isPrimaryVtAuto={isPrimaryVtAuto}
            publicBaseUrl={openWebsiteHref}
            onDirtyChange={setAboutDirty}
            onAboutSaved={(nextAbout) => {
              onSiteUpdated?.({
                ...(site as ManagedSiteSummary),
                about_config: nextAbout,
                branding: isPrimaryVtAuto
                  ? site.branding
                  : { ...(site.branding || {}), aboutConfig: nextAbout },
              } as WhiteLabelSite)
            }}
          />
        )}

        {section === 'settings' && showAdminSettingsTab && (
          <SiteAdminSettingsPanel
            key={`admin-settings-${site.id}`}
            site={site}
            isPrimaryVtAuto={isPrimaryVtAuto}
            onSiteUpdated={(updated) => onSiteUpdated?.(updated)}
          />
        )}
      </div>
    </div>
  )
}
