import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  GripVertical,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react'
import {
  ABOUT_ALBUM_CATEGORY_LABELS,
  MAX_ABOUT_ALBUM_PHOTOS,
  buildPartnerDefaultAboutConfig,
  buildPrimaryDefaultAboutConfig,
  normalizeAboutConfig,
  type AboutAlbumCategory,
  type AboutAlbumPhoto,
  type AboutPageConfig,
  type AboutWhyIcon,
} from '../public/aboutConfig'
import {
  saveSiteAboutConfig,
  uploadAboutPhotoToR2,
  type ManagedSiteSummary,
} from '../services/siteManagement.service'

interface Props {
  mode: 'admin' | 'partner'
  site: ManagedSiteSummary
  isPrimaryVtAuto?: boolean
  publicBaseUrl: string
  onDirtyChange?: (dirty: boolean) => void
  onAboutSaved?: (saved: AboutPageConfig) => void
}

const WHY_ICON_OPTIONS: { value: AboutWhyIcon; label: string }[] = [
  { value: 'car', label: 'Xe đa dạng' },
  { value: 'shield-check', label: 'Kiểm tra / Bảo đảm' },
  { value: 'wallet', label: 'Trả góp / Tài chính' },
  { value: 'file-check', label: 'Thủ tục / Giấy tờ' },
  { value: 'search', label: 'Tìm xe theo yêu cầu' },
  { value: 'headphones', label: 'Hỗ trợ sau bán hàng' },
]

function SortableAlbumRow({
  photo,
  index,
  total,
  busy,
  onCaptionChange,
  onCategoryChange,
  onReplaceClick,
  onDelete,
  onMove,
}: {
  photo: AboutAlbumPhoto
  index: number
  total: number
  busy: boolean
  onCaptionChange: (id: string, caption: string) => void
  onCategoryChange: (id: string, cat: AboutAlbumCategory) => void
  onReplaceClick: (id: string) => void
  onDelete: (id: string) => void
  onMove: (index: number, delta: -1 | 1) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: photo.id,
    disabled: busy,
  })
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid="about-album-admin-item"
      className={`flex flex-col gap-3 rounded-xl border bg-slate-50/70 p-3 sm:flex-row sm:items-center ${
        isDragging ? 'z-20 border-sky-400 bg-white shadow-md' : 'border-slate-200'
      }`}
    >
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          {...attributes}
          {...listeners}
          disabled={busy}
          data-testid="about-album-drag-handle"
          aria-label={`Kéo thả để sắp xếp ảnh ${index + 1}`}
          className="inline-flex h-9 w-8 cursor-grab touch-none items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-slate-700 active:cursor-grabbing disabled:opacity-40"
        >
          <GripVertical size={15} />
        </button>
        <img
          src={photo.url}
          alt={photo.caption || `Ảnh thực tế ${index + 1}`}
          className="h-14 w-20 shrink-0 rounded-lg border border-slate-200 object-cover bg-slate-100"
        />
      </div>

      <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
        <select
          value={photo.category}
          onChange={(e) => onCategoryChange(photo.id, e.target.value as AboutAlbumCategory)}
          disabled={busy}
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 focus:border-slate-400 focus:outline-none"
        >
          {Object.entries(ABOUT_ALBUM_CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={photo.caption}
          maxLength={200}
          disabled={busy}
          onChange={(e) => onCaptionChange(photo.id, e.target.value)}
          placeholder="Chú thích ảnh (tùy chọn)..."
          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
        />
      </div>

      <div className="flex shrink-0 items-center justify-end gap-1.5">
        <button
          type="button"
          disabled={busy || index === 0}
          onClick={() => onMove(index, -1)}
          aria-label={`Đưa ảnh ${index + 1} lên`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
        >
          <ArrowUp size={14} />
        </button>
        <button
          type="button"
          disabled={busy || index === total - 1}
          onClick={() => onMove(index, 1)}
          aria-label={`Đưa ảnh ${index + 1} xuống`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
        >
          <ArrowDown size={14} />
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onReplaceClick(photo.id)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
        >
          <RefreshCw size={12} />
          <span>Thay</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onDelete(photo.id)}
          aria-label={`Xóa ảnh ${index + 1}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-40"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  )
}

function buildPublicAboutHref(baseUrl: string): string {
  try {
    const parsed = new URL(baseUrl, window.location.origin)
    parsed.pathname = '/about'
    return parsed.toString()
  } catch {
    return '/about'
  }
}

function getInitialAboutForm(site: ManagedSiteSummary, isPrimaryVtAuto: boolean): AboutPageConfig {
  const defaultTemplate = isPrimaryVtAuto
    ? buildPrimaryDefaultAboutConfig(site.name || 'DXEHAN')
    : buildPartnerDefaultAboutConfig(site.name || 'Showroom')
  const raw =
    site.about_config ??
    (site.branding && typeof site.branding === 'object'
      ? (site.branding as Record<string, unknown>).aboutConfig
      : undefined)
  return normalizeAboutConfig(raw, undefined, defaultTemplate)
}

export default function SiteAboutManagerPanel({
  mode,
  site,
  isPrimaryVtAuto = false,
  publicBaseUrl,
  onDirtyChange,
  onAboutSaved,
}: Props) {
  const [form, setForm] = useState<AboutPageConfig>(() => getInitialAboutForm(site, isPrimaryVtAuto))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const heroFileRef = useRef<HTMLInputElement>(null)
  const seoFileRef = useRef<HTMLInputElement>(null)
  const albumMultiRef = useRef<HTMLInputElement>(null)
  const albumReplaceRef = useRef<HTMLInputElement>(null)
  const replaceAlbumIdRef = useRef<string | null>(null)
  const officeFileRef = useRef<HTMLInputElement>(null)
  const officeSlotRef = useRef<number>(0)
  const uploadAbortRef = useRef<AbortController | null>(null)
  const dndId = useId()

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  useEffect(() => {
    setForm(getInitialAboutForm(site, isPrimaryVtAuto))
    setDirty(false)
    setToast(null)
    setError(null)
  }, [site.id, site.about_config, site.branding, site.name, isPrimaryVtAuto])

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  useEffect(() => {
    return () => uploadAbortRef.current?.abort()
  }, [])

  function updateForm(updater: (prev: AboutPageConfig) => AboutPageConfig) {
    setForm(updater)
    setDirty(true)
    setToast(null)
  }

  async function uploadSingleImage(file: File, slotName: string, onSuccess: (url: string) => void) {
    uploadAbortRef.current?.abort()
    const controller = new AbortController()
    uploadAbortRef.current = controller
    setUploadingSlot(slotName)
    setError(null)
    try {
      const url = await uploadAboutPhotoToR2(mode, String(site.id), file, controller.signal)
      if (!controller.signal.aborted) {
        onSuccess(url)
        setDirty(true)
        setToast('Đã tải ảnh lên R2 — bấm "Lưu trang giới thiệu" để xuất bản.')
      }
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode === 'aborted' || controller.signal.aborted) return
      setError(err instanceof Error ? err.message : 'Tải ảnh thất bại.')
    } finally {
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null
      setUploadingSlot(null)
    }
  }

  async function handleAlbumMultiUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    const remaining = MAX_ABOUT_ALBUM_PHOTOS - form.albumPhotos.length
    if (remaining <= 0) {
      setError(`Album ảnh tối đa ${MAX_ABOUT_ALBUM_PHOTOS} ảnh.`)
      return
    }
    const batch = files.slice(0, remaining)
    uploadAbortRef.current?.abort()
    const controller = new AbortController()
    uploadAbortRef.current = controller
    setUploadingSlot('album-multi')
    setError(null)
    try {
      const uploaded: AboutAlbumPhoto[] = []
      for (const file of batch) {
        const url = await uploadAboutPhotoToR2(mode, String(site.id), file, controller.signal)
        uploaded.push({
          id: `alb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url,
          caption: '',
          category: 'office',
        })
      }
      if (!controller.signal.aborted && uploaded.length > 0) {
        updateForm((prev) => ({
          ...prev,
          albumPhotos: [...prev.albumPhotos, ...uploaded].slice(0, MAX_ABOUT_ALBUM_PHOTOS),
        }))
        setToast(`Đã tải lên ${uploaded.length} ảnh vào album — bấm "Lưu trang giới thiệu" để xuất bản.`)
      }
    } catch (err) {
      if ((err as { errorCode?: string })?.errorCode === 'aborted' || controller.signal.aborted) return
      setError(err instanceof Error ? err.message : 'Tải ảnh album thất bại.')
    } finally {
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null
      setUploadingSlot(null)
    }
  }

  function handleAlbumDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    updateForm((prev) => {
      const oldIdx = prev.albumPhotos.findIndex((p) => p.id === active.id)
      const newIdx = prev.albumPhotos.findIndex((p) => p.id === over.id)
      if (oldIdx === -1 || newIdx === -1) return prev
      return { ...prev, albumPhotos: arrayMove(prev.albumPhotos, oldIdx, newIdx) }
    })
  }

  async function handleSave() {
    if (uploadingSlot) return
    setSaving(true)
    setError(null)
    setToast(null)
    try {
      const saved = await saveSiteAboutConfig(mode, site, form, isPrimaryVtAuto)
      setForm(saved)
      setDirty(false)
      onAboutSaved?.(saved)
      setToast(`Đã lưu & cập nhật trang Giới thiệu cho ${site.name}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu nội dung trang giới thiệu.')
    } finally {
      setSaving(false)
    }
  }

  const brandingObj = (site.branding || {}) as Record<string, unknown>
  const existingPhone = typeof brandingObj.phoneDisplay === 'string' ? brandingObj.phoneDisplay : ''
  const existingAddr1 = typeof brandingObj.address1 === 'string' ? brandingObj.address1 : ''
  const existingAddr2 = typeof brandingObj.address2 === 'string' ? brandingObj.address2 : ''
  const busy = Boolean(uploadingSlot) || saving
  const openAboutUrl = buildPublicAboutHref(publicBaseUrl)

  return (
    <div className="space-y-5" data-testid="about-manager-panel">
      {/* Header action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">Trang giới thiệu “{form.menuLabel || `Về ${site.name}`}” (/about)</h2>
            {dirty && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                Chưa lưu thay đổi
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Lưu độc lập cho website <code className="font-mono font-semibold">{site.brand_key || site.id}</code> (phiên bản{' '}
            <code className="font-mono font-semibold">{site.ui_version || 'vtauto-v2'}</code>). Không ảnh hưởng các website khác.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={openAboutUrl}
            target="_blank"
            rel="noreferrer"
            data-testid="about-open-live-link"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink size={13} />
            <span>Mở trang giới thiệu</span>
          </a>
          <button
            type="button"
            data-testid="about-save-btn"
            disabled={busy}
            onClick={() => void handleSave()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>{saving ? 'Đang lưu...' : 'Lưu trang giới thiệu'}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-700">
          <Check size={14} />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          <AlertCircle size={14} />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Bật/tắt trang & SEO */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">1. Trạng thái trang, Menu & SEO</h3>
            <p className="text-xs text-slate-500">Bật/tắt mục menu “{form.menuLabel || `Về ${site.name}`}” trên điều hướng Desktop & Mobile.</p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              data-testid="about-enabled-toggle"
              checked={form.enabled}
              onChange={(e) => updateForm((p) => ({ ...p, enabled: e.target.checked }))}
              className="h-4 w-4 accent-brand-600"
            />
            <span>Hiển thị trang giới thiệu</span>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tiêu đề menu</label>
            <input
              type="text"
              maxLength={60}
              value={form.menuLabel}
              onChange={(e) => updateForm((p) => ({ ...p, menuLabel: e.target.value }))}
              className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">SEO Title</label>
            <input
              type="text"
              maxLength={160}
              value={form.seoTitle}
              onChange={(e) => updateForm((p) => ({ ...p, seoTitle: e.target.value }))}
              className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">SEO Description</label>
            <textarea
              rows={2}
              maxLength={400}
              value={form.seoDescription}
              onChange={(e) => updateForm((p) => ({ ...p, seoDescription: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <input
              ref={seoFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void uploadSingleImage(file, 'seo-og', (url) => updateForm((p) => ({ ...p, seoImageUrl: url })))
              }}
            />
            {form.seoImageUrl && (
              <img src={form.seoImageUrl} alt="OG preview" className="h-12 w-20 rounded-lg border border-slate-200 object-cover" />
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => seoFileRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {uploadingSlot === 'seo-og' ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
              <span>{form.seoImageUrl ? 'Đổi ảnh OG (/about)' : 'Tải ảnh OG (/about)'}</span>
            </button>
            {form.seoImageUrl && (
              <button
                type="button"
                onClick={() => updateForm((p) => ({ ...p, seoImageUrl: '' }))}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Xóa ảnh OG
              </button>
            )}
          </div>
        </div>
      </section>

      {/* A. Giới thiệu doanh nghiệp */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">A. Giới thiệu doanh nghiệp</h3>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.heroEnabled}
              onChange={(e) => updateForm((p) => ({ ...p, heroEnabled: e.target.checked }))}
              className="h-4 w-4 accent-brand-600"
            />
            <span>Hiển thị</span>
          </label>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tiêu đề chính</label>
            <input
              type="text"
              maxLength={180}
              value={form.heroTitle}
              onChange={(e) => updateForm((p) => ({ ...p, heroTitle: e.target.value }))}
              className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nội dung giới thiệu</label>
            <textarea
              rows={5}
              maxLength={4000}
              value={form.heroBody}
              onChange={(e) => updateForm((p) => ({ ...p, heroBody: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-900 focus:border-slate-400 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={heroFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void uploadSingleImage(file, 'hero', (url) => updateForm((p) => ({ ...p, heroImageUrl: url })))
              }}
            />
            {form.heroImageUrl && (
              <img src={form.heroImageUrl} alt="Ảnh bìa" className="h-16 w-28 rounded-xl border border-slate-200 object-cover" />
            )}
            <button
              type="button"
              disabled={busy}
              data-testid="about-hero-upload-btn"
              onClick={() => heroFileRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {uploadingSlot === 'hero' ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
              <span>{form.heroImageUrl ? 'Đổi ảnh bìa R2' : 'Tải ảnh bìa doanh nghiệp lên R2'}</span>
            </button>
            {form.heroImageUrl && (
              <button
                type="button"
                onClick={() => updateForm((p) => ({ ...p, heroImageUrl: '' }))}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Xóa ảnh bìa
              </button>
            )}
          </div>
        </div>
      </section>

      {/* B. Tại sao lựa chọn VT AUTO */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-slate-900">B. Tại sao lựa chọn {site.name}?</h3>
            <button
              type="button"
              disabled={form.whyItems.length >= 12}
              onClick={() =>
                updateForm((p) => ({
                  ...p,
                  whyItems: [
                    ...p.whyItems,
                    { id: `why-${Date.now()}`, icon: 'car', title: 'Lý do mới', description: '', enabled: true },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <Plus size={12} /> Thêm thẻ
            </button>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.whyEnabled}
              onChange={(e) => updateForm((p) => ({ ...p, whyEnabled: e.target.checked }))}
              className="h-4 w-4 accent-brand-600"
            />
            <span>Hiển thị</span>
          </label>
        </div>

        <input
          type="text"
          maxLength={120}
          value={form.whyTitle}
          onChange={(e) => updateForm((p) => ({ ...p, whyTitle: e.target.value }))}
          className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-900 focus:border-slate-400 focus:outline-none"
        />

        <div className="space-y-2.5">
          {form.whyItems.map((item, idx) => (
            <div key={item.id} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-12">
              <div className="sm:col-span-3">
                <select
                  value={item.icon}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      whyItems: p.whyItems.map((x) => (x.id === item.id ? { ...x, icon: e.target.value as AboutWhyIcon } : x)),
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"
                >
                  {WHY_ICON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  maxLength={120}
                  value={item.title}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      whyItems: p.whyItems.map((x) => (x.id === item.id ? { ...x, title: e.target.value } : x)),
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  type="text"
                  maxLength={400}
                  value={item.description}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      whyItems: p.whyItems.map((x) => (x.id === item.id ? { ...x, description: e.target.value } : x)),
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                />
              </div>
              <div className="flex items-center justify-end gap-1 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={item.enabled}
                  title="Hiển thị thẻ này"
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      whyItems: p.whyItems.map((x) => (x.id === item.id ? { ...x, enabled: e.target.checked } : x)),
                    }))
                  }
                  className="h-4 w-4 accent-brand-600"
                />
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() =>
                    updateForm((p) => ({ ...p, whyItems: arrayMove(p.whyItems, idx, idx - 1) }))
                  }
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 disabled:opacity-40"
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  disabled={idx === form.whyItems.length - 1}
                  onClick={() =>
                    updateForm((p) => ({ ...p, whyItems: arrayMove(p.whyItems, idx, idx + 1) }))
                  }
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 disabled:opacity-40"
                >
                  <ArrowDown size={12} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateForm((p) => ({ ...p, whyItems: p.whyItems.filter((x) => x.id !== item.id) }))
                  }
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-rose-200 bg-rose-50 text-rose-600"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* C. Album ảnh thực tế (tối đa 20 ảnh) */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              C. Hình ảnh thực tế tại {site.name} ({form.albumPhotos.length}/{MAX_ABOUT_ALBUM_PHOTOS} ảnh)
            </h3>
            <p className="text-xs text-slate-500">Không dùng ảnh mẫu hay ảnh AI; nếu chưa có ảnh khu vực này sẽ tự ẩn.</p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.albumEnabled}
              onChange={(e) => updateForm((p) => ({ ...p, albumEnabled: e.target.checked }))}
              className="h-4 w-4 accent-brand-600"
            />
            <span>Hiển thị</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            maxLength={120}
            value={form.albumTitle}
            onChange={(e) => updateForm((p) => ({ ...p, albumTitle: e.target.value }))}
            className="h-9 min-w-[240px] flex-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
          />
          <input
            ref={albumMultiRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void handleAlbumMultiUpload(e)}
          />
          <input
            ref={albumReplaceRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              const targetId = replaceAlbumIdRef.current
              if (file && targetId) {
                void uploadSingleImage(file, `replace-${targetId}`, (url) =>
                  updateForm((p) => ({
                    ...p,
                    albumPhotos: p.albumPhotos.map((ph) => (ph.id === targetId ? { ...ph, url } : ph)),
                  })),
                )
              }
            }}
          />
          <button
            type="button"
            disabled={busy || form.albumPhotos.length >= MAX_ABOUT_ALBUM_PHOTOS}
            data-testid="about-album-upload-btn"
            onClick={() => albumMultiRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-45"
          >
            {uploadingSlot === 'album-multi' ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
            <span>Tải ảnh lên R2</span>
          </button>
        </div>

        <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleAlbumDragEnd}>
          <SortableContext items={form.albumPhotos.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {form.albumPhotos.map((photo, idx) => (
                <SortableAlbumRow
                  key={photo.id}
                  photo={photo}
                  index={idx}
                  total={form.albumPhotos.length}
                  busy={busy}
                  onCaptionChange={(id, caption) =>
                    updateForm((p) => ({
                      ...p,
                      albumPhotos: p.albumPhotos.map((ph) => (ph.id === id ? { ...ph, caption } : ph)),
                    }))
                  }
                  onCategoryChange={(id, category) =>
                    updateForm((p) => ({
                      ...p,
                      albumPhotos: p.albumPhotos.map((ph) => (ph.id === id ? { ...ph, category } : ph)),
                    }))
                  }
                  onReplaceClick={(id) => {
                    replaceAlbumIdRef.current = id
                    albumReplaceRef.current?.click()
                  }}
                  onDelete={(id) =>
                    updateForm((p) => ({
                      ...p,
                      albumPhotos: p.albumPhotos.filter((ph) => ph.id !== id),
                    }))
                  }
                  onMove={(i, delta) =>
                    updateForm((p) => ({
                      ...p,
                      albumPhotos: arrayMove(p.albumPhotos, i, i + delta),
                    }))
                  }
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </section>

      {/* D. Quy trình mua xe */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-slate-900">D. Quy trình mua xe ({form.processSteps.length} bước)</h3>
            <button
              type="button"
              disabled={form.processSteps.length >= 10}
              onClick={() =>
                updateForm((p) => ({
                  ...p,
                  processSteps: [
                    ...p.processSteps,
                    { id: `step-${Date.now()}`, title: `Bước ${p.processSteps.length + 1}`, description: '' },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <Plus size={12} /> Thêm bước
            </button>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.processEnabled}
              onChange={(e) => updateForm((p) => ({ ...p, processEnabled: e.target.checked }))}
              className="h-4 w-4 accent-brand-600"
            />
            <span>Hiển thị</span>
          </label>
        </div>

        <input
          type="text"
          maxLength={120}
          value={form.processTitle}
          onChange={(e) => updateForm((p) => ({ ...p, processTitle: e.target.value }))}
          className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs font-semibold"
        />

        <div className="space-y-2">
          {form.processSteps.map((step, idx) => (
            <div key={step.id} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-12">
              <div className="flex items-center gap-2 sm:col-span-4">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-white">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={step.title}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      processSteps: p.processSteps.map((st) => (st.id === step.id ? { ...st, title: e.target.value } : st)),
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                />
              </div>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  maxLength={400}
                  value={step.description}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      processSteps: p.processSteps.map((st) =>
                        st.id === step.id ? { ...st, description: e.target.value } : st,
                      ),
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                />
              </div>
              <div className="flex items-center justify-end gap-1 sm:col-span-2">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => updateForm((p) => ({ ...p, processSteps: arrayMove(p.processSteps, idx, idx - 1) }))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 disabled:opacity-40"
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  disabled={idx === form.processSteps.length - 1}
                  onClick={() => updateForm((p) => ({ ...p, processSteps: arrayMove(p.processSteps, idx, idx + 1) }))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 disabled:opacity-40"
                >
                  <ArrowDown size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => updateForm((p) => ({ ...p, processSteps: p.processSteps.filter((st) => st.id !== step.id) }))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-rose-200 bg-rose-50 text-rose-600"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* E. Hệ thống văn phòng (dùng chung hotline & địa chỉ từ cấu hình website) */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">E. Hệ thống văn phòng</h3>
            <p className="text-xs text-slate-500">
              Địa chỉ và Hotline (<strong>{existingPhone || '—'}</strong>) dùng chung từ tab “Liên hệ & Mạng xã hội”, không nhập trùng lặp.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.officesEnabled}
              onChange={(e) => updateForm((p) => ({ ...p, officesEnabled: e.target.checked }))}
              className="h-4 w-4 accent-brand-600"
            />
            <span>Hiển thị</span>
          </label>
        </div>

        <input
          ref={officeFileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            const slotIdx = officeSlotRef.current
            if (file) {
              void uploadSingleImage(file, `office-${slotIdx}`, (url) =>
                updateForm((p) => ({
                  ...p,
                  officeExtras: p.officeExtras.map((o) => (o.slotIndex === slotIdx ? { ...o, imageUrl: url } : o)),
                })),
              )
            }
          }}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          {form.officeExtras.map((off) => {
            const sharedAddress = off.slotIndex === 0 ? existingAddr1 : existingAddr2
            return (
              <div key={off.slotIndex} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-800">
                    <MapPin size={13} /> Cơ sở {off.slotIndex + 1}
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold">
                    <input
                      type="checkbox"
                      checked={off.enabled}
                      onChange={(e) =>
                        updateForm((p) => ({
                          ...p,
                          officeExtras: p.officeExtras.map((x) =>
                            x.slotIndex === off.slotIndex ? { ...x, enabled: e.target.checked } : x,
                          ),
                        }))
                      }
                      className="h-3.5 w-3.5 accent-brand-600"
                    />
                    <span>Bật</span>
                  </label>
                </div>

                <div className="rounded-lg bg-white px-2.5 py-2 text-[11px] text-slate-600 border border-slate-200/70">
                  Địa chỉ dùng chung: <strong className="text-slate-800">{sharedAddress || 'Chưa thiết lập ở Liên hệ'}</strong>
                </div>

                <input
                  type="text"
                  maxLength={120}
                  value={off.officeName}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      officeExtras: p.officeExtras.map((x) =>
                        x.slotIndex === off.slotIndex ? { ...x, officeName: e.target.value } : x,
                      ),
                    }))
                  }
                  placeholder="Tên văn phòng"
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                />

                <input
                  type="text"
                  maxLength={120}
                  value={off.hours}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      officeExtras: p.officeExtras.map((x) =>
                        x.slotIndex === off.slotIndex ? { ...x, hours: e.target.value } : x,
                      ),
                    }))
                  }
                  placeholder="Giờ làm việc (bỏ trống sẽ ẩn, VD: 09:00 – 19:00)"
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                />

                <input
                  type="text"
                  maxLength={2048}
                  value={off.mapUrl}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      officeExtras: p.officeExtras.map((x) =>
                        x.slotIndex === off.slotIndex ? { ...x, mapUrl: e.target.value } : x,
                      ),
                    }))
                  }
                  placeholder="Link Naver Map hoặc Kakao Map (https://...)"
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                />

                <div className="flex items-center gap-2">
                  {off.imageUrl && (
                    <img src={off.imageUrl} alt={off.officeName} className="h-10 w-16 rounded border border-slate-200 object-cover" />
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      officeSlotRef.current = off.slotIndex
                      officeFileRef.current?.click()
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {uploadingSlot === `office-${off.slotIndex}` ? <Loader2 size={12} className="animate-spin" /> : <ImagePlus size={12} />}
                    <span>{off.imageUrl ? 'Đổi ảnh văn phòng' : 'Tải ảnh văn phòng R2'}</span>
                  </button>
                  {off.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        updateForm((p) => ({
                          ...p,
                          officeExtras: p.officeExtras.map((x) =>
                            x.slotIndex === off.slotIndex ? { ...x, imageUrl: '' } : x,
                          ),
                        }))
                      }
                      className="text-[11px] font-semibold text-rose-600 hover:underline"
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* F. Chính sách mua bán và bảo hành */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">F. Chính sách mua bán và bảo hành</h3>
            <p className="text-xs text-slate-500">
              Chỉ hiển thị công khai những mục đã nhập nội dung và được bật công khai. Nếu tất cả đều tắt hoặc trống, khu vực này sẽ tự ẩn.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.policiesEnabled}
              onChange={(e) => updateForm((p) => ({ ...p, policiesEnabled: e.target.checked }))}
              className="h-4 w-4 accent-brand-600"
            />
            <span>Bật khu vực chính sách</span>
          </label>
        </div>

        <div className="space-y-3">
          {form.policies.map((pol) => (
            <div key={pol.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  maxLength={160}
                  value={pol.title}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      policies: p.policies.map((x) => (x.id === pol.id ? { ...x, title: e.target.value } : x)),
                    }))
                  }
                  className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={pol.enabled}
                    onChange={(e) =>
                      updateForm((p) => ({
                        ...p,
                        policies: p.policies.map((x) => (x.id === pol.id ? { ...x, enabled: e.target.checked } : x)),
                      }))
                    }
                    className="h-3.5 w-3.5 accent-brand-600"
                  />
                  <span>Công khai mục này</span>
                </label>
              </div>
              <textarea
                rows={3}
                maxLength={3000}
                value={pol.content}
                placeholder="Nhập nội dung chính sách chính thức (bỏ trống để tiếp tục ẩn)..."
                onChange={(e) =>
                  updateForm((p) => ({
                    ...p,
                    policies: p.policies.map((x) => (x.id === pol.id ? { ...x, content: e.target.value } : x)),
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed"
              />
            </div>
          ))}
        </div>
      </section>

      {/* G. Kêu gọi hành động cuối trang */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">G. Kêu gọi hành động cuối trang</h3>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.ctaEnabled}
              onChange={(e) => updateForm((p) => ({ ...p, ctaEnabled: e.target.checked }))}
              className="h-4 w-4 accent-brand-600"
            />
            <span>Hiển thị</span>
          </label>
        </div>

        <input
          type="text"
          maxLength={180}
          value={form.ctaTitle}
          onChange={(e) => updateForm((p) => ({ ...p, ctaTitle: e.target.value }))}
          className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs font-semibold"
        />
        <input
          type="text"
          maxLength={400}
          value={form.ctaSubtitle}
          onChange={(e) => updateForm((p) => ({ ...p, ctaSubtitle: e.target.value }))}
          placeholder="Mô tả ngắn bên dưới (tùy chọn)"
          className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs"
        />
      </section>
    </div>
  )
}
