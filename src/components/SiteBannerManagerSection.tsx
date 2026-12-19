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
  Check,
  ChevronDown,
  ChevronUp,
  GripVertical,
  ImagePlus,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react'
import type { WhiteLabelSite } from './WhiteLabelSitesEditor'
import {
  MAX_BANNER_IMAGES,
  normalizeBannerImages,
  saveSiteBrandingFields,
  uploadSiteBannerToR2,
} from '../services/siteManagement.service'

interface BannerDraftItem {
  id: string
  url: string
}

function toDraftItems(urls: string[]): BannerDraftItem[] {
  return urls.map((url, idx) => ({
    id: `banner-${idx}-${Math.random().toString(36).slice(2, 8)}`,
    url,
  }))
}

function SortableBannerRow({
  item,
  index,
  total,
  busy,
  onMove,
  onReplaceClick,
  onDelete,
}: {
  item: BannerDraftItem
  index: number
  total: number
  busy: boolean
  onMove: (index: number, delta: -1 | 1) => void
  onReplaceClick: (itemId: string) => void
  onDelete: (itemId: string) => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: busy })

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid="banner-admin-item"
      data-banner-url={item.url}
      className={`flex flex-col gap-3 rounded-xl border bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between ${
        isDragging ? 'z-20 border-sky-400 bg-white shadow-md' : 'border-slate-200'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          {...attributes}
          {...listeners}
          disabled={busy}
          data-testid="banner-drag-handle"
          aria-label={`Kéo thả để sắp xếp banner ${index + 1}`}
          title="Kéo thả để đổi thứ tự"
          className="inline-flex h-9 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-slate-700 active:cursor-grabbing disabled:opacity-40"
        >
          <GripVertical size={16} />
        </button>

        <div className="aspect-[3/1] w-36 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:w-48">
          <img
            src={item.url}
            alt={`Banner ${index + 1}`}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-800">
            Banner #{index + 1}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {index === 0 ? 'Hiển thị đầu tiên' : `Thứ tự hiển thị ${index + 1}`}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => onMove(index, -1)}
          disabled={busy || index === 0}
          aria-label={`Đưa banner ${index + 1} lên`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"
        >
          <ChevronUp size={14} />
        </button>
        <button
          type="button"
          onClick={() => onMove(index, 1)}
          disabled={busy || index >= total - 1}
          aria-label={`Đưa banner ${index + 1} xuống`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"
        >
          <ChevronDown size={14} />
        </button>
        <button
          type="button"
          onClick={() => onReplaceClick(item.id)}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
        >
          <RefreshCw size={12} />
          <span>Thay ảnh</span>
        </button>
        <button
          type="button"
          onClick={() => onDelete(item.id)}
          disabled={busy}
          aria-label={`Xóa banner ${index + 1}`}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-45"
        >
          <Trash2 size={12} />
          <span>Xóa</span>
        </button>
      </div>
    </div>
  )
}

export interface SiteBannerManagerSectionProps {
  mode: 'admin' | 'partner'
  site: WhiteLabelSite
  themePrimary: string
  onSiteUpdated?: (updated: WhiteLabelSite) => void
  onDirtyChange?: (dirty: boolean) => void
}

export default function SiteBannerManagerSection({
  mode,
  site,
  themePrimary,
  onSiteUpdated,
  onDirtyChange,
}: SiteBannerManagerSectionProps) {
  const switchId = useId()
  const multiInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const replaceTargetIdRef = useRef<string | null>(null)
  const activeSiteIdRef = useRef(String(site.id))
  const uploadAbortRef = useRef<AbortController | null>(null)

  const [bannerEnabled, setBannerEnabled] = useState<boolean>(() => Boolean(site.branding?.bannerEnabled))
  const [items, setItems] = useState<BannerDraftItem[]>(() =>
    toDraftItems(normalizeBannerImages(site.branding?.bannerImages)),
  )
  const [dirty, setDirty] = useState(false)
  const [uploadingStatus, setUploadingStatus] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  useEffect(() => {
    activeSiteIdRef.current = String(site.id)
    uploadAbortRef.current?.abort()
    uploadAbortRef.current = null
    setUploadingStatus(null)
    setSaving(false)
    setBannerEnabled(Boolean(site.branding?.bannerEnabled))
    setItems(toDraftItems(normalizeBannerImages(site.branding?.bannerImages)))
    setDirty(false)
    setError(null)
    setToast(null)
  }, [site.id])

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  const busy = Boolean(uploadingStatus) || saving

  const handleMultiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || [])
    e.target.value = ''
    if (!picked.length) return

    const remaining = MAX_BANNER_IMAGES - items.length
    if (remaining <= 0) {
      setError(`Đã đạt tối đa ${MAX_BANNER_IMAGES} ảnh banner. Vui lòng xóa hoặc thay ảnh hiện có.`)
      return
    }

    const toUpload = picked.slice(0, remaining)
    const skippedCount = picked.length - toUpload.length
    const targetSiteId = String(site.id)

    uploadAbortRef.current?.abort()
    const controller = new AbortController()
    uploadAbortRef.current = controller

    setError(
      skippedCount > 0
        ? `Chỉ được tải thêm ${remaining} ảnh để không vượt quá giới hạn ${MAX_BANNER_IMAGES} ảnh.`
        : null,
    )
    setToast(null)

    const uploadedUrls: string[] = []
    try {
      for (let i = 0; i < toUpload.length; i += 1) {
        if (controller.signal.aborted || activeSiteIdRef.current !== targetSiteId) return
        setUploadingStatus(`Đang tối ưu & tải ảnh ${i + 1}/${toUpload.length}...`)
        const assetUrl = await uploadSiteBannerToR2(mode, targetSiteId, toUpload[i], controller.signal)
        if (controller.signal.aborted || activeSiteIdRef.current !== targetSiteId) return
        uploadedUrls.push(assetUrl)
      }
      if (uploadedUrls.length > 0) {
        setItems((prev) => [...prev, ...toDraftItems(uploadedUrls)].slice(0, MAX_BANNER_IMAGES))
        setDirty(true)
        setToast(
          `Đã tải lên ${uploadedUrls.length} ảnh banner. Bấm "Lưu banner" để áp dụng lên Public Web.`,
        )
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        if (uploadedUrls.length > 0) {
          setItems((prev) => [...prev, ...toDraftItems(uploadedUrls)].slice(0, MAX_BANNER_IMAGES))
          setDirty(true)
        }
        setError(err instanceof Error ? err.message : 'Tải ảnh banner thất bại.')
      }
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null
        setUploadingStatus(null)
      }
    }
  }

  const handleTriggerReplace = (itemId: string) => {
    replaceTargetIdRef.current = itemId
    replaceInputRef.current?.click()
  }

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    const targetItemId = replaceTargetIdRef.current
    e.target.value = ''
    replaceTargetIdRef.current = null
    if (!file || !targetItemId) return

    const targetSiteId = String(site.id)
    uploadAbortRef.current?.abort()
    const controller = new AbortController()
    uploadAbortRef.current = controller

    setError(null)
    setToast(null)
    setUploadingStatus('Đang tối ưu & thay ảnh banner...')
    try {
      const assetUrl = await uploadSiteBannerToR2(mode, targetSiteId, file, controller.signal)
      if (controller.signal.aborted || activeSiteIdRef.current !== targetSiteId) return
      setItems((prev) => prev.map((it) => (it.id === targetItemId ? { ...it, url: assetUrl } : it)))
      setDirty(true)
      setToast('Đã thay ảnh banner mới. Bấm "Lưu banner" để áp dụng lên Public Web.')
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Thay ảnh banner thất bại.')
      }
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null
        setUploadingStatus(null)
      }
    }
  }

  const handleDelete = (itemId: string) => {
    setItems((prev) => prev.filter((it) => it.id !== itemId))
    setDirty(true)
    setToast(null)
    setError(null)
  }

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIndex = index + delta
    if (nextIndex < 0 || nextIndex >= items.length) return
    setItems((prev) => arrayMove(prev, index, nextIndex))
    setDirty(true)
    setToast(null)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setItems((prev) => {
      const oldIndex = prev.findIndex((it) => it.id === String(active.id))
      const newIndex = prev.findIndex((it) => it.id === String(over.id))
      if (oldIndex < 0 || newIndex < 0) return prev
      return arrayMove(prev, oldIndex, newIndex)
    })
    setDirty(true)
    setToast(null)
  }

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    setToast(null)
    try {
      const bannerImages = items.map((it) => it.url).slice(0, MAX_BANNER_IMAGES)
      const updated = await saveSiteBrandingFields(mode, site, {
        bannerEnabled,
        bannerImages,
      })
      onSiteUpdated?.(updated)
      setBannerEnabled(Boolean(updated.branding?.bannerEnabled))
      setItems(toDraftItems(normalizeBannerImages(updated.branding?.bannerImages)))
      setDirty(false)
      setToast('Đã lưu & cập nhật Banner trang chủ')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu banner trang chủ thất bại.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      data-testid="site-banner-manager"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">Banner trang chủ</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              {items.length} / {MAX_BANNER_IMAGES} ảnh
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Tỷ lệ 3:1 • Khuyến nghị 1800 × 600 px • PNG, JPG, WebP (tối ưu dung lượng tự động)
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={busy}
          data-testid="save-banner-btn"
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50"
          style={{ backgroundColor: themePrimary }}
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          <span>{saving ? 'Đang lưu...' : 'Lưu banner'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {error}
        </div>
      )}
      {toast && (
        <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
          <Check size={14} />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <label htmlFor={switchId} className="cursor-pointer select-none">
          <div className="text-xs font-semibold text-slate-800">
            Hiển thị banner trên trang chủ
          </div>
          <div className="text-[11px] text-slate-500">
            {bannerEnabled
              ? 'Banner sẽ hiển thị ngay dưới Header khi có ít nhất 1 ảnh.'
              : 'Đang tắt — khu vực banner sẽ ẩn hoàn toàn trên trang chủ.'}
          </div>
        </label>

        <button
          id={switchId}
          type="button"
          role="switch"
          aria-checked={bannerEnabled}
          disabled={busy}
          onClick={() => {
            setBannerEnabled((prev) => !prev)
            setDirty(true)
            setToast(null)
          }}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 ${
            bannerEnabled ? 'bg-sky-600' : 'bg-slate-300'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
              bannerEnabled ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          ref={multiInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={handleMultiUpload}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleReplaceFile}
        />

        <button
          type="button"
          onClick={() => multiInputRef.current?.click()}
          disabled={busy || items.length >= MAX_BANNER_IMAGES}
          data-testid="upload-banner-btn"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {uploadingStatus ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
          <span>
            {uploadingStatus
              ? uploadingStatus
              : items.length >= MAX_BANNER_IMAGES
                ? `Đã đủ ${MAX_BANNER_IMAGES} ảnh banner`
                : 'Tải lên ảnh banner (chọn nhiều ảnh)'}
          </span>
        </button>

        {items.length > 1 && (
          <span className="text-[11px] text-slate-500">
            Kéo biểu tượng ⋮⋮ hoặc dùng nút mũi tên để sắp xếp thứ tự.
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
          Chưa có ảnh banner nào cho {site.name}. Tải lên tối đa {MAX_BANNER_IMAGES} ảnh tỷ lệ 3:1 để hiển thị slideshow trên trang chủ.
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={items.map((it) => it.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <SortableBannerRow
                  key={item.id}
                  item={item}
                  index={idx}
                  total={items.length}
                  busy={busy}
                  onMove={handleMove}
                  onReplaceClick={handleTriggerReplace}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </section>
  )
}
