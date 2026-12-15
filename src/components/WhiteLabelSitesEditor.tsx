import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  Facebook,
  Globe2,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquare,
  Music2,
  Palette,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { apiGet, apiPost, apiPut, getApiBaseUrl } from '../services/api.client'
import { useIsAdminMode } from '../hooks/useAuthRole'

type Status = 'draft' | 'active' | 'disabled'
type TabKey = 'branding' | 'contact' | 'settings'

type Site = {
  id: string | number
  brand_key: string
  origin: string | null
  name: string
  status: Status
  branding: Record<string, unknown>
}

interface EditorForm {
  brandKey: string
  domainInput: string
  status: Status
  siteName: string
  slogan: string
  logoUrl: string
  faviconUrl: string
  primaryColor: string
  phone: string
  address1: string
  address2: string
  facebookUrl: string
  messengerUrl: string
  zaloUrl: string
  kakaoUrl: string
  tiktokUrl: string
  socialTitle: string
  socialDescription: string
  socialImageUrl: string
}

const PRESET_COLORS = [
  { hex: '#1f59a8', label: 'Xanh dương' },
  { hex: '#0f172a', label: 'Đen xám' },
  { hex: '#059669', label: 'Xanh ngọc' },
  { hex: '#dc2626', label: 'Đỏ' },
  { hex: '#d97706', label: 'Vàng cam' },
  { hex: '#7c3aed', label: 'Tím' },
  { hex: '#0d9488', label: 'Xanh cổ vịt' },
]

const STATUS_META: Record<Status, { label: string; badge: string }> = {
  draft: { label: 'Bản nháp', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  active: { label: 'Hoạt động', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  disabled: { label: 'Đã tắt', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function fromSite(site: Site): EditorForm {
  const b = site.branding || {}
  return {
    brandKey: site.brand_key,
    domainInput: site.origin || '',
    status: site.status || 'draft',
    siteName: str(b.siteName) || site.name || '',
    slogan: str(b.slogan) || str(b.tagline),
    logoUrl: str(b.logoUrl),
    faviconUrl: str(b.faviconUrl),
    primaryColor: /^#[0-9a-fA-F]{6}$/.test(str(b.primaryColor)) ? str(b.primaryColor) : '#1f59a8',
    phone: str(b.phoneDisplay) || str(b.phoneRaw),
    address1: str(b.address1),
    address2: str(b.address2),
    facebookUrl: str(b.facebookUrl),
    messengerUrl: str(b.messengerUrl),
    zaloUrl: str(b.zaloUrl),
    kakaoUrl: str(b.kakaoUrl),
    tiktokUrl: str(b.tiktokUrl),
    socialTitle: str(b.socialTitle),
    socialDescription: str(b.socialDescription),
    socialImageUrl: str(b.socialImageUrl),
  }
}

function blankForm(): EditorForm {
  return {
    brandKey: '',
    domainInput: '',
    status: 'draft',
    siteName: '',
    slogan: '',
    logoUrl: '',
    faviconUrl: '',
    primaryColor: '#1f59a8',
    phone: '',
    address1: '',
    address2: '',
    facebookUrl: '',
    messengerUrl: '',
    zaloUrl: '',
    kakaoUrl: '',
    tiktokUrl: '',
    socialTitle: '',
    socialDescription: '',
    socialImageUrl: '',
  }
}

function generateBrandKey(siteName: string): string {
  const ascii = siteName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32)
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${ascii || 'brand'}_${suffix}`
}

function normalizePhoneRaw(display: string): string {
  const trimmed = display.trim()
  if (!trimmed) return ''
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return ''
  if (trimmed.startsWith('+')) return `+${digits}`
  if (digits.startsWith('0')) return `+82${digits.slice(1)}`
  if (digits.startsWith('82')) return `+${digits}`
  return `+${digits}`
}

function deriveTiktokDisplay(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return ''
  const match = trimmed.match(/tiktok\.com\/(@[^/?#\s]+)/i)
  return match ? match[1] : ''
}

function normalizeDomainToOrigin(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  const url = new URL(withScheme)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hostname.includes('*')) {
    throw new Error('invalid_domain')
  }
  return url.origin
}

function isValidWebUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return true
  try {
    const u = new URL(trimmed)
    return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password
  } catch {
    return false
  }
}

function serializeForm(form: EditorForm): string {
  return JSON.stringify(form)
}

function ImageUploadCard({
  label,
  hint,
  value,
  uploading,
  compact = false,
  onUpload,
  onRemove,
}: {
  label: string
  hint: string
  value: string
  uploading: boolean
  compact?: boolean
  onUpload: (file: File) => void
  onRemove: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-slate-800">{label}</div>
          <div className="mt-0.5 text-xs text-slate-500">{hint}</div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          disabled={uploading}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onUpload(file)
            e.target.value = ''
          }}
        />
      </div>

      <div className={`mt-3 flex ${compact ? 'items-center gap-3' : 'flex-col sm:flex-row sm:items-center gap-4'}`}>
        <div
          className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white ${
            compact ? 'h-14 w-14' : 'h-24 w-44'
          }`}
        >
          {value ? (
            <img src={value} alt={label} className="max-h-full max-w-full object-contain p-1.5" />
          ) : (
            <div className="flex flex-col items-center gap-1 text-slate-400">
              <ImagePlus size={compact ? 18 : 22} />
              {!compact && <span className="text-[11px]">Chưa có ảnh</span>}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="btn-secondary !min-h-[38px] !px-3.5 !py-2 text-xs"
          >
            {uploading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : value ? (
              <RefreshCw size={14} />
            ) : (
              <ImagePlus size={14} />
            )}
            {uploading ? 'Đang tải ảnh...' : value ? 'Thay đổi ảnh' : 'Tải ảnh lên'}
          </button>
          {value && (
            <button
              type="button"
              disabled={uploading}
              onClick={onRemove}
              className="btn-danger !min-h-[38px] !px-3.5 !py-2 text-xs"
            >
              <Trash2 size={14} />
              Xóa
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

type UploadField = 'logoUrl' | 'faviconUrl' | 'socialImageUrl'

function Editor() {
  const [sites, setSites] = useState<Site[]>([])
  const [selected, setSelected] = useState<string>('new')
  const [form, setForm] = useState<EditorForm>(blankForm)
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => serializeForm(blankForm()))
  const [tab, setTab] = useState<TabKey>('branding')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [uploadingField, setUploadingField] = useState<UploadField | null>(null)
  const [saving, setSaving] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string; onRetry?: () => void } | null>(null)

  const savingRef = useRef(false)
  const uploadingRef = useRef(false)
  const previewingRef = useRef(false)
  const uploadAbortRef = useRef<AbortController | null>(null)
  const saveAbortRef = useRef<AbortController | null>(null)
  const previewAbortRef = useRef<AbortController | null>(null)

  const abortInFlight = () => {
    uploadAbortRef.current?.abort()
    saveAbortRef.current?.abort()
    previewAbortRef.current?.abort()
  }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    apiGet<Site[]>('/api/branding/sites', { signal: controller.signal, timeoutMs: 15000 })
      .then((rows) => {
        if (!active) return
        setSites(rows)
        if (rows.length > 0) {
          const first = rows.find((s) => s.brand_key === 't_auto') || rows[0]
          const nextForm = fromSite(first)
          setSelected(String(first.id))
          setForm(nextForm)
          setSavedSnapshot(serializeForm(nextForm))
        }
      })
      .catch(() => {
        if (active) {
          setFeedback({
            kind: 'error',
            text: 'Không thể tải danh sách website đối tác. Vui lòng kiểm tra kết nối.',
          })
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
      abortInFlight()
    }
  }, [])

  const isDirty = useMemo(() => serializeForm(form) !== savedSnapshot, [form, savedSnapshot])

  function selectSite(id: string) {
    abortInFlight()
    setUploadingField(null)
    setSaving(false)
    setPreviewing(false)
    uploadingRef.current = false
    savingRef.current = false
    previewingRef.current = false
    setSelected(id)
    const site = sites.find((s) => String(s.id) === id)
    const nextForm = site ? fromSite(site) : blankForm()
    setForm(nextForm)
    setSavedSnapshot(serializeForm(nextForm))
    setFeedback(null)
  }

  function updateField<K extends keyof EditorForm>(key: K, value: EditorForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setFeedback(null)
  }

  function buildPayload(): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } {
    const siteName = form.siteName.trim()
    if (!siteName) {
      return { ok: false, error: 'Vui lòng nhập Tên thương hiệu trước khi lưu.' }
    }

    let origin: string | null = null
    if (form.domainInput.trim()) {
      try {
        origin = normalizeDomainToOrigin(form.domainInput)
      } catch {
        return {
          ok: false,
          error: 'Tên miền website chưa đúng định dạng (ví dụ: https://t-auto.kr).',
        }
      }
    }

    const socialChecks: Array<[string, string]> = [
      ['Facebook', form.facebookUrl],
      ['Messenger', form.messengerUrl],
      ['Zalo', form.zaloUrl],
      ['KakaoTalk', form.kakaoUrl],
      ['TikTok', form.tiktokUrl],
    ]
    for (const [label, url] of socialChecks) {
      if (!isValidWebUrl(url)) {
        return { ok: false, error: `Đường dẫn ${label} phải bắt đầu bằng https:// hoặc http://.` }
      }
    }

    const brandKey = selected === 'new' ? generateBrandKey(siteName) : form.brandKey
    const phoneDisplay = form.phone.trim()
    const phoneRaw = normalizePhoneRaw(phoneDisplay)
    const tiktokUrl = form.tiktokUrl.trim()
    const tiktokDisplay = deriveTiktokDisplay(tiktokUrl)
    const status: Status = form.status === 'active' && !origin ? 'draft' : form.status

    return {
      ok: true,
      payload: {
        brand_key: brandKey,
        origin,
        name: siteName,
        status,
        branding: {
          siteName,
          tagline: '',
          slogan: form.slogan.trim(),
          logoUrl: form.logoUrl.trim(),
          faviconUrl: form.faviconUrl.trim(),
          primaryColor: /^#[0-9a-fA-F]{6}$/.test(form.primaryColor) ? form.primaryColor : '#1f59a8',
          socialTitle: form.socialTitle.trim(),
          socialDescription: form.socialDescription.trim(),
          socialImageUrl: form.socialImageUrl.trim(),
          address1: form.address1.trim(),
          address2: form.address2.trim(),
          phoneDisplay,
          phoneRaw,
          facebookUrl: form.facebookUrl.trim(),
          messengerUrl: form.messengerUrl.trim(),
          zaloUrl: form.zaloUrl.trim(),
          kakaoUrl: form.kakaoUrl.trim(),
          tiktokUrl,
          tiktokDisplay,
        },
      },
    }
  }

  async function saveChanges(): Promise<Site | null> {
    if (savingRef.current) return null
    const built = buildPayload()
    if (!built.ok) {
      setFeedback({ kind: 'error', text: built.error })
      return null
    }
    const controller = new AbortController()
    saveAbortRef.current = controller
    savingRef.current = true
    setSaving(true)
    setFeedback(null)
    try {
      const saved =
        selected === 'new'
          ? await apiPost<Site>('/api/branding/sites', built.payload, { signal: controller.signal, timeoutMs: 20000 })
          : await apiPut<Site>(`/api/branding/sites/${encodeURIComponent(selected)}`, built.payload, { signal: controller.signal, timeoutMs: 20000 })
      setSites((current) =>
        [...current.filter((s) => String(s.id) !== String(saved.id)), saved].sort(
          (a, b) => Number(a.id) - Number(b.id),
        ),
      )
      const nextForm = fromSite(saved)
      setSelected(String(saved.id))
      setForm(nextForm)
      setSavedSnapshot(serializeForm(nextForm))
      setFeedback({ kind: 'success', text: 'Đã lưu thay đổi thương hiệu.' })
      return saved
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode !== 'aborted') {
        setFeedback({
          kind: 'error',
          text: `Không thể lưu thay đổi: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          onRetry: () => void saveChanges(),
        })
      }
      return null
    } finally {
      savingRef.current = false
      setSaving(false)
      if (saveAbortRef.current === controller) saveAbortRef.current = null
    }
  }

  async function handleUpload(field: UploadField, file: File) {
    if (uploadingRef.current) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
      setFeedback({ kind: 'error', text: 'Vui lòng chọn ảnh PNG, JPEG hoặc WebP dung lượng tối đa 2 MB.' })
      return
    }
    const controller = new AbortController()
    uploadAbortRef.current = controller
    uploadingRef.current = true
    setUploadingField(field)
    setFeedback(null)
    try {
      // 1. Request short-lived presigned PUT URL (reuses proven vehicle-image R2 pipeline)
      const presigned = await apiPost<{ uploadUrl: string; key: string; path: string }>(
        '/api/branding-assets/presigned-upload',
        {
          siteId: selected !== 'new' && /^[1-9]\d{0,17}$/.test(selected) ? selected : null,
          fileName: file.name || `${field}.png`,
          fileSize: file.size,
          mimeType: file.type,
        },
        { signal: controller.signal, timeoutMs: 15000 },
      )

      // 2. Direct browser PUT to Cloudflare R2 with bounded 25s timeout
      const putController = new AbortController()
      let putTimedOut = false
      const putTimer = setTimeout(() => {
        putTimedOut = true
        putController.abort()
      }, 25000)
      const onOuterAbort = () => putController.abort()
      controller.signal.addEventListener('abort', onOuterAbort, { once: true })
      try {
        const r2Res = await fetch(presigned.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
          signal: putController.signal,
        })
        if (!r2Res.ok) {
          throw new Error(`Tải ảnh lên lưu trữ thất bại (HTTP ${r2Res.status}).`)
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          if (putTimedOut) throw new Error('Tải ảnh lên lưu trữ bị quá thời gian (25s). Vui lòng thử lại.')
          const abortErr = new Error('Yêu cầu đã bị hủy.') as Error & { errorCode?: string }
          abortErr.errorCode = 'aborted'
          throw abortErr
        }
        throw err
      } finally {
        clearTimeout(putTimer)
        controller.signal.removeEventListener('abort', onOuterAbort)
      }

      // 3. Server-side confirmation of object existence, size, MIME, and image signature
      const confirmed = await apiPost<{ verified: boolean; path: string }>(
        '/api/branding-assets/confirm-upload',
        { key: presigned.key },
        { signal: controller.signal, timeoutMs: 15000 },
      )

      updateField(field, `${getApiBaseUrl()}${confirmed.path}`)
      setFeedback({ kind: 'success', text: 'Đã tải ảnh lên. Nhấn "Lưu thay đổi" để áp dụng.' })
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode !== 'aborted') {
        setFeedback({
          kind: 'error',
          text: `Không thể tải ảnh lên: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          onRetry: () => void handleUpload(field, file),
        })
      }
    } finally {
      uploadingRef.current = false
      setUploadingField(null)
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null
    }
  }

  async function openPreview() {
    if (previewingRef.current) return
    const tabWindow = window.open('', '_blank')
    if (!tabWindow) {
      setFeedback({ kind: 'error', text: 'Trình duyệt đã chặn cửa sổ xem trước. Vui lòng cho phép mở tab mới.' })
      return
    }
    tabWindow.opener = null

    let targetId = selected
    if (selected === 'new' || isDirty) {
      const saved = await saveChanges()
      if (!saved) {
        tabWindow.close()
        return
      }
      targetId = String(saved.id)
    }

    const controller = new AbortController()
    previewAbortRef.current = controller
    previewingRef.current = true
    setPreviewing(true)
    try {
      const { token } = await apiPost<{ token: string }>(
        `/api/preview/sites/${encodeURIComponent(targetId)}/token`,
        undefined,
        { signal: controller.signal, timeoutMs: 20000 },
      )
      tabWindow.location.replace(`${window.location.origin}/?mode=public#preview=${encodeURIComponent(token)}`)
    } catch (err) {
      tabWindow.close()
      if ((err as { errorCode?: string })?.errorCode !== 'aborted') {
        setFeedback({
          kind: 'error',
          text: `Không thể mở xem trước: ${err instanceof Error ? err.message : 'lỗi không xác định'}`,
          onRetry: () => void openPreview(),
        })
      }
    } finally {
      previewingRef.current = false
      setPreviewing(false)
      if (previewAbortRef.current === controller) previewAbortRef.current = null
    }
  }

  const autoSeoTitle = [form.siteName.trim(), form.slogan.trim()].filter(Boolean).join(' — ') || 'Tên thương hiệu — Slogan'
  const autoSeoDesc = form.slogan.trim() || 'Mô tả tự động theo slogan của thương hiệu'

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-24">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý website đối tác</h1>
          <p className="mt-1 text-sm text-slate-500">
            Tùy chỉnh thương hiệu, liên hệ và cấu hình cho từng website đối tác. Kho xe và hình ảnh xe được đồng bộ tự động.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => selectSite('new')}
          className="btn-secondary shrink-0 !min-h-[40px] !px-3.5 !py-2 text-sm"
        >
          <Plus size={16} />
          Thêm website mới
        </button>
      </div>

      {/* Website selector */}
      <section className="card p-4">
        <div className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">
          Danh sách website đối tác
        </div>
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-slate-500">
            <Loader2 size={16} className="animate-spin" />
            Đang tải danh sách website...
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sites.map((site) => {
              const active = String(site.id) === selected
              const sLogo = str(site.branding?.logoUrl)
              const sName = str(site.branding?.siteName) || site.name
              const meta = STATUS_META[site.status] || STATUS_META.draft
              return (
                <button
                  key={site.id}
                  type="button"
                  disabled={saving}
                  onClick={() => selectSite(String(site.id))}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-brand-500 bg-brand-50/50 ring-2 ring-brand-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {sLogo ? (
                      <img src={sLogo} alt={sName} className="max-h-full max-w-full object-contain p-1" />
                    ) : (
                      <span className="text-sm font-bold text-slate-700">{sName.slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900">{sName}</span>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badge}`}>
                        {meta.label}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                      <Globe2 size={12} className="shrink-0" />
                      <span className="truncate">{site.origin || 'Chưa gắn tên miền'}</span>
                    </div>
                  </div>
                </button>
              )
            })}
            {selected === 'new' && (
              <div className="flex items-center gap-3 rounded-xl border border-brand-500 bg-brand-50/50 p-3 ring-2 ring-brand-500/20">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-brand-300 bg-white text-brand-600">
                  <Plus size={18} />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {form.siteName.trim() || 'Website đối tác mới'}
                  </div>
                  <div className="text-xs text-slate-500">Đang tạo bản nháp mới</div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Tabs + Editor */}
      {!loading && (
        <section className="card overflow-hidden">
          {/* Tab navigation */}
          <div className="flex border-b border-slate-200 bg-slate-50/60 px-3 pt-2 sm:px-5">
            {(
              [
                ['branding', 'Thương hiệu', Sparkles],
                ['contact', 'Liên hệ', Phone],
                ['settings', 'Cài đặt', Settings2],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = tab === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
                    active
                      ? 'border-brand-600 text-brand-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon size={16} />
                  {label}
                </button>
              )
            })}
          </div>

          <div className="p-4 sm:p-6">
            {/* TAB 1: THƯƠNG HIỆU */}
            {tab === 'branding' && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-5 lg:col-span-7">
                  <ImageUploadCard
                    label="Logo thương hiệu"
                    hint="Hỗ trợ PNG, JPEG, WebP tối đa 2 MB. Logo cũng được dùng làm biểu tượng tab trình duyệt mặc định."
                    value={form.logoUrl}
                    uploading={uploadingField === 'logoUrl'}
                    onUpload={(file) => void handleUpload('logoUrl', file)}
                    onRemove={() => updateField('logoUrl', '')}
                  />

                  <div>
                    <label className="label">
                      Tên thương hiệu <span className="text-rose-500">*</span>
                    </label>
                    <input
                      className="input"
                      required
                      maxLength={120}
                      placeholder="Ví dụ: T-auto"
                      value={form.siteName}
                      onChange={(e) => updateField('siteName', e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="label">Slogan</label>
                    <input
                      className="input"
                      maxLength={250}
                      placeholder="Ví dụ: Xe cũ tại Hàn Quốc"
                      value={form.slogan}
                      onChange={(e) => updateField('slogan', e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="label flex items-center gap-1.5">
                      <Palette size={15} className="text-slate-500" />
                      Màu sắc chủ đạo
                    </label>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {PRESET_COLORS.map((c) => {
                        const selectedColor = form.primaryColor.toLowerCase() === c.hex.toLowerCase()
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            title={c.label}
                            aria-label={c.label}
                            onClick={() => updateField('primaryColor', c.hex)}
                            className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition ${
                              selectedColor ? 'scale-110 border-slate-900 shadow-sm' : 'border-white shadow'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          >
                            {selectedColor && <Check size={16} className="text-white" />}
                          </button>
                        )
                      })}
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                        <span
                          className="h-4 w-4 rounded-full border border-slate-300"
                          style={{ backgroundColor: form.primaryColor }}
                        />
                        Màu tùy chỉnh
                        <input
                          type="color"
                          aria-label="Chọn màu tùy chỉnh"
                          value={form.primaryColor}
                          onChange={(e) => updateField('primaryColor', e.target.value)}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Live branding preview */}
                <div className="lg:col-span-5">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
                        Xem nhanh giao diện
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500 border border-slate-200">
                        Khách hàng
                      </span>
                    </div>
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                      <div className="border-b border-slate-100 px-4 py-3 text-center">
                        {form.logoUrl ? (
                          <img
                            src={form.logoUrl}
                            alt={form.siteName || 'Logo'}
                            className="mx-auto max-h-14 max-w-full object-contain"
                          />
                        ) : (
                          <div>
                            <div className="text-lg font-bold text-slate-900">
                              {form.siteName.trim() || 'Tên thương hiệu'}
                            </div>
                            {form.slogan.trim() && (
                              <div className="text-xs text-slate-500">{form.slogan.trim()}</div>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="space-y-3 p-4">
                        <div className="h-24 rounded-lg bg-slate-100 p-3 flex flex-col justify-between">
                          <div className="h-3 w-28 rounded bg-slate-200" />
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-600">Xe đang có</span>
                            <span
                              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-white"
                              style={{ backgroundColor: form.primaryColor }}
                            >
                              Xem chi tiết
                            </span>
                          </div>
                        </div>
                        <div className="border-t border-slate-100 pt-2 text-center text-[11px] text-slate-400">
                          © {new Date().getFullYear()} {form.siteName.trim() || 'Tên thương hiệu'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: LIÊN HỆ */}
            {tab === 'contact' && (
              <div className="max-w-3xl space-y-5">
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                  Các trường để trống sẽ tự động ẩn trên website khách hàng và không hiển thị thông tin của đơn vị khác.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="label flex items-center gap-1.5">
                      <Phone size={15} className="text-emerald-600" />
                      Số điện thoại liên hệ
                    </label>
                    <input
                      className="input"
                      maxLength={80}
                      placeholder="Ví dụ: 010-1234-5678 (Anh A)"
                      value={form.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="label flex items-center gap-1.5">
                      <MapPin size={15} className="text-rose-500" />
                      Địa chỉ văn phòng 1
                    </label>
                    <input
                      className="input"
                      maxLength={300}
                      placeholder="Nhập địa chỉ cơ sở chính"
                      value={form.address1}
                      onChange={(e) => updateField('address1', e.target.value)}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="label flex items-center gap-1.5">
                      <MapPin size={15} className="text-slate-400" />
                      Địa chỉ văn phòng 2 (tùy chọn)
                    </label>
                    <input
                      className="input"
                      maxLength={300}
                      placeholder="Nhập địa chỉ cơ sở 2 nếu có"
                      value={form.address2}
                      onChange={(e) => updateField('address2', e.target.value)}
                    />
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-5">
                  <div className="mb-3 text-sm font-semibold text-slate-800">Kênh mạng xã hội &amp; Nhắn tin</div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label flex items-center gap-1.5">
                        <Facebook size={15} className="text-[#1877F2]" />
                        Facebook
                      </label>
                      <input
                        className="input"
                        placeholder="https://www.facebook.com/..."
                        value={form.facebookUrl}
                        onChange={(e) => updateField('facebookUrl', e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="label flex items-center gap-1.5">
                        <MessageCircle size={15} className="text-[#0084FF]" />
                        Messenger
                      </label>
                      <input
                        className="input"
                        placeholder="https://m.me/..."
                        value={form.messengerUrl}
                        onChange={(e) => updateField('messengerUrl', e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="label flex items-center gap-1.5">
                        <MessageCircle size={15} className="text-sky-600" />
                        Zalo
                      </label>
                      <input
                        className="input"
                        placeholder="https://zalo.me/..."
                        value={form.zaloUrl}
                        onChange={(e) => updateField('zaloUrl', e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="label flex items-center gap-1.5">
                        <MessageSquare size={15} className="text-amber-500" />
                        KakaoTalk
                      </label>
                      <input
                        className="input"
                        placeholder="https://open.kakao.com/o/..."
                        value={form.kakaoUrl}
                        onChange={(e) => updateField('kakaoUrl', e.target.value)}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="label flex items-center gap-1.5">
                        <Music2 size={15} className="text-slate-900" />
                        TikTok
                      </label>
                      <input
                        className="input"
                        placeholder="https://www.tiktok.com/@ten_kenh"
                        value={form.tiktokUrl}
                        onChange={(e) => updateField('tiktokUrl', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: CÀI ĐẶT */}
            {tab === 'settings' && (
              <div className="max-w-3xl space-y-6">
                <div>
                  <label className="label flex items-center gap-1.5">
                    <Globe2 size={15} className="text-brand-600" />
                    Tên miền website (tùy chọn)
                  </label>
                  <input
                    className="input"
                    placeholder="Ví dụ: https://t-auto.kr (có thể để trống khi đang tạo bản nháp)"
                    value={form.domainInput}
                    onChange={(e) => updateField('domainInput', e.target.value)}
                  />
                  <p className="mt-1.5 text-xs text-slate-500">
                    Không cần tên miền để lưu hoặc xem trước website đối tác. Chỉ gắn tên miền sau khi đã mua và trỏ DNS thành công.
                  </p>
                </div>

                <div>
                  <label className="label">Trạng thái website</label>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {(
                      [
                        {
                          value: 'draft',
                          title: 'Bản nháp',
                          desc: 'Chỉnh sửa và xem trước nội bộ',
                          disabled: false,
                        },
                        {
                          value: 'disabled',
                          title: 'Đã tắt',
                          desc: 'Ngừng hiển thị công khai',
                          disabled: false,
                        },
                        {
                          value: 'active',
                          title: 'Hoạt động công khai',
                          desc: 'Tạm khóa trước khi hoàn tất bảo mật',
                          disabled: form.status !== 'active',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = form.status === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={opt.disabled}
                          onClick={() => updateField('status', opt.value)}
                          className={`rounded-xl border p-3.5 text-left transition ${
                            active
                              ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20'
                              : opt.disabled
                                ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="text-sm font-semibold text-slate-900">{opt.title}</div>
                          <div className="mt-0.5 text-xs text-slate-500">{opt.desc}</div>
                        </button>
                      )
                    })}
                  </div>
                  <p className="mt-2 text-xs text-amber-700">
                    Kích hoạt công khai đang tạm khóa cho đến khi tên miền đối tác và các yêu cầu bảo mật production được kiểm tra đầy đủ.
                  </p>
                </div>

                {/* Collapsed Cài đặt nâng cao */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/50">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((v) => !v)}
                    aria-expanded={advancedOpen}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <span>Cài đặt nâng cao</span>
                    {advancedOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>

                  {advancedOpen && (
                    <div className="space-y-4 border-t border-slate-200 bg-white p-4">
                      <div>
                        <label className="label">Tiêu đề SEO (tùy chọn)</label>
                        <input
                          className="input"
                          maxLength={200}
                          placeholder={autoSeoTitle}
                          value={form.socialTitle}
                          onChange={(e) => updateField('socialTitle', e.target.value)}
                        />
                      </div>

                      <div>
                        <label className="label">Mô tả SEO (tùy chọn)</label>
                        <textarea
                          className="input min-h-[84px]"
                          maxLength={500}
                          placeholder={autoSeoDesc}
                          value={form.socialDescription}
                          onChange={(e) => updateField('socialDescription', e.target.value)}
                        />
                      </div>

                      <ImageUploadCard
                        label="Favicon tùy chỉnh (tùy chọn)"
                        hint="Mặc định tự động lấy theo logo thương hiệu. Chỉ tải lên nếu muốn dùng biểu tượng riêng."
                        value={form.faviconUrl}
                        uploading={uploadingField === 'faviconUrl'}
                        compact
                        onUpload={(file) => void handleUpload('faviconUrl', file)}
                        onRemove={() => updateField('faviconUrl', '')}
                      />

                      <ImageUploadCard
                        label="Ảnh chia sẻ mạng xã hội (tùy chọn)"
                        hint="Hiển thị khi chia sẻ liên kết website trên mạng xã hội."
                        value={form.socialImageUrl}
                        uploading={uploadingField === 'socialImageUrl'}
                        compact
                        onUpload={(file) => void handleUpload('socialImageUrl', file)}
                        onRemove={() => updateField('socialImageUrl', '')}
                      />

                      {form.brandKey && (
                        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                          <span>Mã định danh nội bộ</span>
                          <code className="font-mono text-slate-700">{form.brandKey}</code>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Sticky action bar */}
      {!loading && (
        <div className="sticky bottom-3 z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {feedback ? (
                <>
                  <span
                    role="status"
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      feedback.kind === 'error' ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {feedback.kind === 'error' ? <AlertCircle size={16} /> : <Check size={16} />}
                    {feedback.text}
                  </span>
                  {feedback.kind === 'error' && feedback.onRetry && (
                    <button
                      type="button"
                      onClick={feedback.onRetry}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <RefreshCw size={12} />
                      Thử lại
                    </button>
                  )}
                </>
              ) : isDirty ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  Có thay đổi chưa lưu
                </span>
              ) : (
                <span className="text-slate-500">Đã đồng bộ với bản lưu gần nhất</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveChanges()}
                className="btn-primary !min-h-[42px] !px-4 !py-2"
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
              <button
                type="button"
                disabled={previewing || saving}
                onClick={() => void openPreview()}
                className="btn-secondary !min-h-[42px] !px-4 !py-2"
              >
                {previewing ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}
                {previewing ? 'Đang mở...' : 'Xem trước website'}
                <ExternalLink size={14} className="text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function WhiteLabelSitesEditor() {
  const isAdmin = useIsAdminMode()
  return isAdmin ? <Editor /> : null
}
