import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Facebook, ExternalLink, Globe2, GripVertical, Image as ImageIcon, Layers, Monitor, Plus, RefreshCw, Share2, Smartphone, X } from 'lucide-react'
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useStore } from '../store/useStore'
import { Modal } from '../components/ui'
import SiteManagementWorkspace from '../components/SiteManagementWorkspace'
import QuickCreateSitePanel from '../components/QuickCreateSitePanel'
import RouteErrorBoundary from '../components/RouteErrorBoundary'
import * as publicWebService from '../services/publicWeb.service'
import type { VehicleImageRow } from '../services/vehicleMedia.service'
import { formatKRW, mileageLabel, fuelLabel, formatPublicVehiclePrice } from '../public/format'
import { getPublicVehicle, getPublicVehicles, getPublicVehicleImages, getPublicOptionDefs, publicVehiclePath } from '../public/publicApi'
import { PRIMARY_CUSTOMER_URL, isPrimaryCustomerOrigin } from '../public/primaryDomain'
import { buildFacebookPost, fetchFacebookImage, facebookPostPhotoUrls } from '../utils/facebookPost'
import { facebookAssistantRequest, encodeFacebookPhoto } from '../utils/facebookAssistant'
import { isAndroidShareDevice, isMobileShareDevice, androidAssistantUrl, mobileFacebookFile, mobileSharePayload, mobileCompatibleShareFiles, mobileDraftExpired, type MobileFacebookDraft } from '../utils/mobileFacebookShare'
import type { Vehicle } from '../types'
import {
  createSitePreviewUrl,
  fetchAdminManagedSites,
  fetchPrimaryVtAutoFallbackSite,
  type ManagedSiteSummary,
} from '../services/siteManagement.service'

/**
 * PRE-WEB — Phase 2.
 *  ① Preview: Public Web THẬT qua iframe (Mobile/Desktop, Làm mới, Mở website)
 *  ② Quản lý xe trên website: bật/tắt is_public, kéo-thả public_sort_order,
 *     xem/đổi ảnh đại diện nhóm 'website'. Lưu ngay vào DB, toast xác nhận.
 * Mutation giới hạn: vehicles.is_public, vehicles.public_sort_order, vehicles.facebook_posted
 * (qua store.updateVehicle) và vehicle_images.sort_order (publicWeb.service).
 */
const PUBLIC_WEB_URL = (() => {
  const configured = (import.meta.env.VITE_PUBLIC_WEB_URL || '').trim()
  if (configured) {
    try {
      const parsed = new URL(configured, window.location.origin)
      if (isPrimaryCustomerOrigin(parsed.origin)) return PRIMARY_CUSTOMER_URL
      if (parsed.origin === window.location.origin) {
        parsed.searchParams.set('mode', 'public')
        parsed.searchParams.set('primary', '1')
      }
      return parsed.toString()
    } catch {
      return configured
    }
  }
  return import.meta.env.DEV
    ? `${window.location.origin}/?mode=public&primary=1`
    : PRIMARY_CUSTOMER_URL
})()

type ListTab = 'visible' | 'coming_soon'
type WebStatus = 'visible' | 'coming_soon' | 'hidden'

const ORDER_TAIL = Number.MAX_SAFE_INTEGER

// ====== Toast (pattern hiện có của project) ======
function useToast() {
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    setToast({ kind, text })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(null), 2600)
  }, [])
  return { toast, showToast }
}

// ====== Ảnh đại diện website (ảnh đầu nhóm 'website') ======
function WebsiteCover({ images, size = 'md' }: { images?: VehicleImageRow[]; size?: 'md' | 'lg' }) {
  const [imgError, setImgError] = useState(false)
  const cover = images?.[0]
  const cls = size === 'md' ? 'h-12 w-14' : 'h-20 w-28'
  if (!cover || imgError) {
    return (
      <div className={`${cls} flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400`}>
        <ImageIcon size={14} />
        <span className="px-0.5 text-center text-[8px] leading-tight">Chưa có ảnh</span>
      </div>
    )
  }
  return (
    <img
      src={cover.thumbnail || cover.downloadUrl || cover.url}
      alt=""
      className={`${cls} shrink-0 rounded-lg object-cover`}
      loading="lazy"
      decoding="async"
      onError={() => setImgError(true)}
    />
  )
}

// ====== Row kéo-thả được (cho tab "Đang hiển thị" & "Sắp về") ======
function SortableVehicleRow({
  vehicle: v,
  images,
  publicPath,
  onStatusChange,
  onOpenCover,
  onPreparePost,
  onTogglePosted,
  postPreparing,
}: {
  vehicle: Vehicle
  images?: VehicleImageRow[]
  publicPath?: string
  onStatusChange: (id: string, status: WebStatus) => void
  onOpenCover: (id: string) => void
  onPreparePost?: (id: string) => void
  onTogglePosted?: (id: string, posted: boolean) => Promise<void>
  postPreparing?: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: v.id })
  return (
    <VehicleRowInner
      vehicle={v}
      images={images}
      publicPath={publicPath}
      onStatusChange={onStatusChange}
      onOpenCover={onOpenCover}
      onPreparePost={onPreparePost}
      onTogglePosted={onTogglePosted}
      postPreparing={postPreparing}
      dragProps={{ attributes, listeners, setNodeRef, transform, transition, isDragging }}
    />
  )
}

function VehicleRowInner({
  vehicle: v,
  images,
  publicPath,
  onStatusChange,
  onOpenCover,
  onPreparePost,
  onTogglePosted,
  postPreparing,
  dragProps,
}: {
  vehicle: Vehicle
  images?: VehicleImageRow[]
  publicPath?: string
  onStatusChange: (id: string, status: WebStatus) => void
  onOpenCover: (id: string) => void
  onPreparePost?: (id: string) => void
  onTogglePosted?: (id: string, posted: boolean) => Promise<void>
  postPreparing?: boolean
  dragProps?: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    attributes: any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    listeners: any
    setNodeRef: (el: HTMLElement | null) => void
    transform: { x: number; y: number; scaleX: number; scaleY: number } | null
    transition: string | undefined
    isDragging: boolean
  }
}) {
  const [savingPosted, setSavingPosted] = useState(false)
  const postedLock = useRef(false)

  async function togglePosted(posted: boolean) {
    if (!onTogglePosted || postedLock.current) return
    postedLock.current = true
    setSavingPosted(true)
    try {
      await onTogglePosted(v.id, posted)
    } finally {
      postedLock.current = false
      setSavingPosted(false)
    }
  }

  const style = dragProps?.transform
    ? { transform: CSS.Translate.toString(dragProps.transform), transition: dragProps.transition }
    : undefined

  const currentWebStatus: WebStatus = v.isPublic ? 'visible' : 'coming_soon'

  return (
    <div
      ref={dragProps?.setNodeRef}
      style={style}
      data-testid={`preweb-vehicle-card-${v.id}`}
      className={`flex h-full min-w-0 items-center gap-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-sm ${
        dragProps?.isDragging ? 'z-10 border-brand-400 shadow-lg' : ''
      }`}
    >
      {dragProps && (
        <button
          type="button"
          {...dragProps.attributes}
          {...dragProps.listeners}
          aria-label="Kéo để sắp xếp thứ tự trên website"
          className="shrink-0 cursor-grab touch-none rounded p-0.5 text-slate-400 hover:bg-slate-50 hover:text-slate-600 active:cursor-grabbing"
        >
          <GripVertical size={15} />
        </button>
      )}

      <WebsiteCover images={images} />

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="truncate text-[13px] font-bold leading-tight text-slate-900">{v.model}</span>
            {v.year != null && <span className="shrink-0 text-[11px] font-medium text-slate-500">{v.year}</span>}
            {onTogglePosted && (
              <label className="ml-auto flex min-h-6 shrink-0 cursor-pointer items-center justify-center px-1" title={v.facebookPosted ? 'Đã đăng Facebook' : 'Chưa đánh dấu đã đăng Facebook'}>
                <input
                  type="checkbox"
                  checked={v.facebookPosted === true}
                  disabled={savingPosted}
                  aria-label={`Đã đăng Facebook: ${v.model} ${v.plate || ''}`}
                  data-testid={`preweb-facebook-posted-${v.id}`}
                  onChange={(e) => void togglePosted(e.target.checked)}
                  className="h-5 w-5 cursor-pointer accent-emerald-600 disabled:cursor-wait"
                />
              </label>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] leading-tight">
            <span className="truncate font-semibold text-brand-600">{v.plate || 'Chưa có biển số'}</span>
            {v.brand && <span className="shrink-0 text-slate-400">·</span>}
            {v.brand && <span className="truncate text-slate-500">{v.brand}</span>}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] leading-tight text-slate-600">
            {mileageLabel(v.mileage) && <span className="shrink-0">{mileageLabel(v.mileage)}</span>}
            <span className="font-semibold text-brand-600">
              {formatKRW(v.sellPrice)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
          {/* Dropdown 2 trạng thái: Đang hiển thị / Sắp về */}
          <select
            value={currentWebStatus}
            onChange={(e) => onStatusChange(v.id, e.target.value as WebStatus)}
            aria-label="Trạng thái hiển thị trên website"
            className={`min-w-0 rounded-md border px-1 py-0.5 text-[10px] font-semibold shadow-xs transition-colors focus:outline-none ${
              currentWebStatus === 'coming_soon'
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-green-300 bg-green-50 text-green-800'
            }`}
          >
            <option value="visible">Đang hiển thị</option>
            <option value="coming_soon">Sắp về</option>
          </select>

          <div className="flex flex-wrap shrink-0 items-center gap-1">
            {onPreparePost && v.isPublic && !v.isComingSoon && (
              <button type="button" disabled={postPreparing} onClick={() => onPreparePost(v.id)}
                title="Mở Facebook, điền nội dung và ảnh xe"
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-brand-300 px-1.5 py-0.5 text-[10px] font-semibold text-brand-600 hover:bg-brand-50 disabled:opacity-50">
                <Facebook size={12} /> {postPreparing ? 'Đang chuẩn bị…' : 'Đăng bài'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenCover(v.id)}
              className="whitespace-nowrap rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:border-brand-300 hover:text-brand-600"
            >
              Ảnh đại diện
            </button>
            {v.isPublic && (
              <a
                href={`${PUBLIC_WEB_URL}${publicPath || publicVehiclePath(v)}`}
                target="_blank"
                rel="noreferrer"
                title="Xem trên website"
                className="rounded-md border border-slate-200 p-0.5 text-slate-500 hover:border-brand-300 hover:text-brand-600"
              >
                <ExternalLink size={12} />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ====== Modal chọn ảnh đại diện website ======
function CoverPickerModal({
  vehicle,
  images,
  onClose,
  onPick,
}: {
  vehicle: Vehicle
  images: VehicleImageRow[]
  onClose: () => void
  onPick: (imageId: string) => Promise<void>
}) {
  const [saving, setSaving] = useState(false)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-800">Ảnh đại diện website</h3>
            <p className="mt-0.5 text-xs text-slate-500">{vehicle.model} — chọn ảnh làm ảnh đầu tiên (giữ nguyên các ảnh khác)</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-2 overflow-y-auto p-4">
          {images.length === 0 && (
            <div className="col-span-3 py-8 text-center text-sm text-slate-400">
              Xe chưa có ảnh nào trong nhóm "Ảnh trên website".
            </div>
          )}
          {images.map((img, idx) => (
            <button
              key={img.id}
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true)
                try {
                  await onPick(img.id)
                } finally {
                  setSaving(false)
                }
              }}
              className={`relative aspect-[4/3] overflow-hidden rounded-lg border-2 transition-colors ${
                idx === 0 ? 'border-brand-500' : 'border-transparent hover:border-brand-300'
              }`}
              title={idx === 0 ? 'Ảnh đại diện hiện tại' : 'Chọn làm ảnh đại diện'}
            >
              <img src={img.thumbnail || img.downloadUrl || img.url} alt="" className="h-full w-full object-cover" loading="lazy" />
              {idx === 0 && (
                <span className="absolute left-1 top-1 rounded bg-brand-600 px-1.5 py-0.5 text-[9px] font-semibold text-white">Hiện tại</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ====== PAGE ======
export default function PreWeb() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [sites, setSites] = useState<ManagedSiteSummary[]>([])
  const [fallbackPrimarySite, setFallbackPrimarySite] = useState<ManagedSiteSummary | null>(null)
  const [loadingSites, setLoadingSites] = useState(true)
  const [siteDirty, setSiteDirty] = useState(false)

  const reloadSites = useCallback(async () => {
    try {
      const list = await fetchAdminManagedSites()
      setSites(list)
      if (!list.some((s) => s.isPrimaryVtAuto)) {
        const fb = await fetchPrimaryVtAutoFallbackSite(PUBLIC_WEB_URL)
        setFallbackPrimarySite(fb)
      }
      return list
    } catch {
      const fb = await fetchPrimaryVtAutoFallbackSite(PUBLIC_WEB_URL)
      setFallbackPrimarySite(fb)
      return []
    } finally {
      setLoadingSites(false)
    }
  }, [])

  useEffect(() => {
    void reloadSites()
  }, [reloadSites])

  const primarySite = useMemo(
    () => sites.find((s) => s.isPrimaryVtAuto) || fallbackPrimarySite,
    [sites, fallbackPrimarySite],
  )
  const partnerSites = useMemo(
    () => sites.filter((s) => !s.isPrimaryVtAuto),
    [sites],
  )

  const rawTab = searchParams.get('tab') || 'vehicles'
  const activeTab = useMemo(() => {
    if (rawTab === 'partners') {
      return partnerSites[0] ? `site:${partnerSites[0].id}` : 'new'
    }
    if (rawTab === 'analytics') {
      return 'vehicles'
    }
    return rawTab
  }, [rawTab, partnerSites])

  const switchTab = (nextTab: string) => {
    if (nextTab === activeTab) return
    if (siteDirty && !window.confirm('Bạn có thay đổi chưa lưu. Chuyển tab sẽ hủy các thay đổi chưa lưu này. Tiếp tục?')) {
      return
    }
    setSiteDirty(false)
    const params = new URLSearchParams()
    params.set('tab', nextTab)
    setSearchParams(params, { replace: false })
  }

  const activePartnerSite = useMemo(() => {
    if (!activeTab.startsWith('site:')) return null
    const id = activeTab.slice(5)
    return partnerSites.find((s) => String(s.id) === String(id)) || null
  }, [activeTab, partnerSites])

  return (
    <div className="space-y-4 pb-8">
      {/* Unified Pre-Web Header & Horizontal Scrollable Tab Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Globe2 size={18} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 sm:text-xl">PRE-WEB</h1>
              <p className="text-xs text-slate-500">
                Trung tâm quản lý xe hiển thị, nhận diện & website đối tác
              </p>
            </div>
          </div>
        </div>

        <nav aria-label="Điều hướng Pre-Web" className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => switchTab('vehicles')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'vehicles'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <Layers size={14} />
            <span>Quản lý xe trên web</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('main')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'main'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <Globe2 size={14} />
            <span>Web chính</span>
          </button>

          {partnerSites.map((site) => {
            const tabKey = `site:${site.id}`
            const isSelected = activeTab === tabKey
            return (
              <button
                key={site.id}
                type="button"
                onClick={() => switchTab(tabKey)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Globe2 size={14} />
                <span>Web {site.name}</span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => switchTab('new')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'new'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-dashed border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Plus size={14} />
            <span>Thêm website</span>
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'vehicles' && (
        <RouteErrorBoundary title="Lỗi hiển thị Quản lý xe trên web">
          <PreWebVehicleManager sites={sites} primarySite={primarySite} />
        </RouteErrorBoundary>
      )}

      {activeTab === 'main' && (
        <RouteErrorBoundary title="Lỗi tải quản lý Web chính">
          {loadingSites || !primarySite ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-40 w-full animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : (
            <SiteManagementWorkspace
              key={`site-${primarySite.id}`}
              mode="admin"
              site={primarySite}
              isPrimaryVtAuto
              embedded
              onDirtyChange={setSiteDirty}
              onSiteUpdated={(updated) => {
                if (String(updated.id) === 'vtauto') {
                  setFallbackPrimarySite({ ...updated, isPrimaryVtAuto: true })
                } else {
                  setSites((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)))
                }
              }}
            />
          )}
        </RouteErrorBoundary>
      )}

      {activeTab.startsWith('site:') && (
        <RouteErrorBoundary title="Lỗi tải quản lý Website đối tác">
          {activePartnerSite ? (
            <SiteManagementWorkspace
              key={`site-${activePartnerSite.id}`}
              mode="admin"
              site={activePartnerSite}
              isPrimaryVtAuto={false}
              embedded
              onDirtyChange={setSiteDirty}
              onSiteUpdated={(updated) =>
                setSites((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)))
              }
            />
          ) : loadingSites ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-40 w-full animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Không tìm thấy website đối tác này.
            </div>
          )}
        </RouteErrorBoundary>
      )}

      {activeTab === 'new' && (
        <RouteErrorBoundary title="Lỗi tải Thêm website đối tác">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-4 border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Tạo website đối tác nhanh</h2>
              <p className="text-xs text-slate-500">
                Chọn giao diện mẫu V1 hoặc V2 từ UI Version Registry. Website mới tự động đồng bộ danh sách xe và mở ngay trang quản lý riêng sau khi tạo.
              </p>
            </div>
            <QuickCreateSitePanel
              existingSites={sites}
              onCreated={(created) => {
                setSites((prev) => {
                  const idStr = String(created.id)
                  const exists = prev.some((s) => String(s.id) === idStr)
                  const nextSummary = { ...created, isPrimaryVtAuto: false }
                  return exists
                    ? prev.map((s) => (String(s.id) === idStr ? nextSummary : s))
                    : [...prev, nextSummary]
                })
                switchTab(`site:${created.id}`)
                void reloadSites()
              }}
            />
          </div>
        </RouteErrorBoundary>
      )}
    </div>
  )
}

function PreWebVehicleManager({
  sites,
  primarySite,
}: {
  sites: ManagedSiteSummary[]
  primarySite: ManagedSiteSummary | null
}) {
  const vehicles = useStore((s) => s.vehicles)
  const updateVehicle = useStore((s) => s.updateVehicle)
  const { toast, showToast } = useToast()

  const [tab, setTab] = useState<ListTab>('visible')
  const [covers, setCovers] = useState<Record<string, VehicleImageRow[]>>({})
  const [publicPaths, setPublicPaths] = useState<Record<string, string>>({})
  const [coverVehicleId, setCoverVehicleId] = useState<string | null>(null)

  const [postPreparing, setPostPreparing] = useState(false)
  const [mobileDraft, setMobileDraft] = useState<MobileFacebookDraft | null>(null)
  const prepareLock = useRef(false)

  async function handleTogglePosted(id: string, posted: boolean) {
    const vehicle = useStore.getState().vehicles.find(v => v.id === id)
    if (!vehicle?.isPublic || vehicle.status !== 'available') return
    try {
      const saved = await updateVehicle(id, { facebookPosted: posted })
      if (!saved) throw new Error('Không lưu được trạng thái')
      showToast('success', posted ? 'Đã đánh dấu đã đăng Facebook' : 'Đã bỏ đánh dấu đăng Facebook')
    } catch {
      showToast('error', 'Không thể lưu trạng thái đăng Facebook. Vui lòng thử lại.')
    }
  }

  async function handlePreparePost(id: string) {
    if (prepareLock.current || mobileDraft) return
    prepareLock.current = true
    setPostPreparing(true)
    let jobId: string | undefined
    const mobile = isMobileShareDevice(navigator)
    try {
      if (!mobile) await facebookAssistantRequest('ping', {}, 2000)
      const [vehicle, images, defs] = await Promise.all([
        getPublicVehicle(id), getPublicVehicleImages(id), getPublicOptionDefs(),
      ])
      if (!vehicle || vehicle.id !== id || !vehicle.isPublic || vehicle.isComingSoon) {
        throw new Error('Xe không còn hiển thị công khai. Vui lòng kiểm tra lại.')
      }
      if (!images.length || images.some(img => img.vehicleId !== id || !img.url)) {
        throw new Error('Không có ảnh website hợp lệ. Vui lòng kiểm tra ảnh xe.')
      }
      const site = primarySite || await fetchPrimaryVtAutoFallbackSite(PUBLIC_WEB_URL)
      const branding = site.branding
      const publicText = (key: string) => typeof branding?.[key] === 'string' ? branding[key] as string : undefined
      const origin = new URL(site.origin || PRIMARY_CUSTOMER_URL)
      const publicOrigin = ['localhost', '127.0.0.1', '::1'].includes(origin.hostname) || origin.protocol !== 'https:'
        || origin.origin === window.location.origin || isPrimaryCustomerOrigin(origin.origin)
        ? PRIMARY_CUSTOMER_URL : origin.origin
      const selected = new Set(vehicle.options || [])
      const options = defs.filter(def => selected.has(def.key) && typeof def.label === 'string')
        .map(def => String(def.label))
      const content = buildFacebookPost(vehicle, {
        price: formatPublicVehiclePrice(vehicle),
        fuel: fuelLabel(vehicle.fuelType),
        mileage: mileageLabel(vehicle.mileage),
        options,
        siteName: publicText('siteName') || site.name || 'DXEHAN',
        phone: publicText('phoneDisplay') || publicText('phoneRaw'),
        address1: publicText('address1'),
        address2: publicText('address2'),
        url: `${publicOrigin}${publicVehiclePath(vehicle)}`,
        requestUrl: `${publicOrigin}/tim-xe`,
      })
      const photoUrls = facebookPostPhotoUrls(images)
      const files: File[] = []
      if (!mobile) {
        const started = await facebookAssistantRequest('begin', { text: content, count: photoUrls.length })
        if (!started.jobId) throw new Error('Tiện ích không tạo được bản nháp.')
        jobId = started.jobId
      }
      let bytesTotal = 0
      for (let i = 0; i < photoUrls.length; i++) {
        const image = await fetchFacebookImage(photoUrls[i])
        bytesTotal += image.bytes.length
        if (bytesTotal > 250 * 1024 * 1024) throw new Error('Gói ảnh vượt quá 250 MB.')
        if (image.bytes.byteLength > 20 * 1024 * 1024) throw new Error('Một ảnh vượt quá 20 MB.')
        if (mobile) files.push(mobileFacebookFile(image, i))
        else await facebookAssistantRequest('photo', { jobId, index: i, name: `${String(i + 1).padStart(2, '0')}.${image.extension}`, base64: encodeFacebookPhoto(image.bytes) })
      }
      // Kiểm tra lại trạng thái trước khi xuất, không tải bài nếu xe vừa bị ẩn/bán.
      const current = useStore.getState().vehicles.find(v => v.id === id)
      const published = await getPublicVehicle(id)
      if (!current?.isPublic || current.status !== 'available' || current.isComingSoon
        || !published?.isPublic || published.isComingSoon) throw new Error('Xe không còn hiển thị công khai.')
      if (mobile) {
        setMobileDraft({ vehicleId: id, name: vehicle.model, text: content, files, vehiclePhotoCount: images.length, preparedAt: Date.now() })
        return
      }
      await facebookAssistantRequest('open', { jobId })
      jobId = undefined
      showToast('success', `Đã mở Facebook với bản nháp ${photoUrls.length} ảnh (ảnh cuối là hướng dẫn tìm xe). Kiểm tra trước khi đăng.`)
    } catch (error) {
      if (jobId) void facebookAssistantRequest('cancel', { jobId }).catch(() => {})
      showToast('error', error instanceof Error ? error.message : 'Không thể chuẩn bị bài Facebook. Vui lòng thử lại.')
    } finally {
      prepareLock.current = false
      setPostPreparing(false)
    }
  }

  // Ảnh website gộp theo xe — 1 query khi mở trang
  useEffect(() => {
    let cancelled = false
    publicWebService
      .getWebsiteImagesGrouped()
      .then((map) => { if (!cancelled) setCovers(map) })
      .catch((err) => console.error('[PreWeb] Failed to load website images:', err))
    return () => { cancelled = true }
  }, [])

  // Chỉ xe CÒN HÀNG (status 'available') được quản lý ở Pre-Web.
  // Xe sold / deposited KHÔNG xuất hiện ở các tab này (dữ liệu giữ nguyên).
  const inStock = useMemo(() => vehicles.filter((v) => v.status === 'available'), [vehicles])
  const visible = useMemo(
    () =>
      inStock
        .filter((v) => Boolean(v.isPublic))
        .sort((a, b) => (a.publicSortOrder ?? ORDER_TAIL) - (b.publicSortOrder ?? ORDER_TAIL)),
    [inStock]
  )
  const comingSoon = useMemo(
    () =>
      inStock
        .filter((v) => !v.isPublic)
        .sort((a, b) => (a.publicSortOrder ?? ORDER_TAIL) - (b.publicSortOrder ?? ORDER_TAIL)),
    [inStock]
  )

  // Use only server-validated slugs; UUID fallback stays safe during refresh/older API rollout.
  useEffect(() => {
    let cancelled = false
    setPublicPaths({})
    void getPublicVehicles().then(rows => {
      if (!cancelled) setPublicPaths(Object.fromEntries(rows.map(v => [v.id, publicVehiclePath(v)])))
    })
    return () => { cancelled = true }
  }, [vehicles])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  // ====== Mutations ======

  // Re-number public_sort_order liên tục 1..N cho xe public (loại trừ excludeId)
  const renumberVisible = useCallback(async (excludeId?: string) => {
    const list = useStore
      .getState()
      .vehicles.filter((v) => v.status === 'available' && v.isPublic && v.id !== excludeId)
      .sort((a, b) => (a.publicSortOrder ?? ORDER_TAIL) - (b.publicSortOrder ?? ORDER_TAIL))
    const updates = list
      .map((v, i) => ({ id: v.id, order: i + 1, current: v.publicSortOrder ?? null }))
      .filter((x) => x.current !== x.order)
    if (updates.length === 0) return
    await Promise.all(updates.map((x) => updateVehicle(x.id, { publicSortOrder: x.order })))
  }, [updateVehicle])

  const handleStatusChange = useCallback(async (id: string, targetStatus: WebStatus) => {
    const v = useStore.getState().vehicles.find((x) => x.id === id)
    if (!v) return

    const patch: { isPublic: boolean; isComingSoon: boolean } =
      targetStatus === 'visible'
        ? { isPublic: true, isComingSoon: false }
        : { isPublic: false, isComingSoon: false }

    try {
      await updateVehicle(id, patch)
      const after = useStore.getState().vehicles.find((x) => x.id === id)
      if (after?.isPublic === patch.isPublic && Boolean(after?.isComingSoon) === patch.isComingSoon) {
        if (!patch.isPublic) {
          await renumberVisible(id)
        }
        showToast('success', 'Đã cập nhật website')
      } else {
        showToast('error', 'Không thể cập nhật — dữ liệu chưa thay đổi')
      }
    } catch (err) {
      console.error('[PreWeb] handleStatusChange failed:', err)
      showToast('error', 'Không thể cập nhật — dữ liệu chưa thay đổi')
    }
  }, [updateVehicle, renumberVisible, showToast])

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e
    if (!over || active.id === over.id) return

    const activeList = tab === 'visible' ? visible : comingSoon
    const oldIndex = activeList.findIndex((v) => v.id === active.id)
    const newIndex = activeList.findIndex((v) => v.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return

    const next = arrayMove(activeList, oldIndex, newIndex)
    const updates = next
      .map((v, i) => ({ id: v.id, order: i + 1, current: v.publicSortOrder ?? null }))
      .filter((x) => x.current !== x.order)
    if (updates.length === 0) return

    Promise.all(updates.map((x) => updateVehicle(x.id, { publicSortOrder: x.order })))
      .then(() => showToast('success', 'Đã cập nhật website'))
      .catch((err) => {
        console.error('[PreWeb] reorder failed:', err)
        showToast('error', 'Không thể cập nhật — dữ liệu chưa thay đổi')
      })
  }

  async function refreshCovers() {
    try {
      setCovers(await publicWebService.getWebsiteImagesGrouped())
    } catch (err) {
      console.error('[PreWeb] refresh covers failed:', err)
    }
  }

  const coverVehicle = coverVehicleId ? vehicles.find((v) => v.id === coverVehicleId) ?? null : null

  return (
    <div className="pb-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* ===== ② QUẢN LÝ XE — trái trên desktop, dưới preview trên mobile ===== */}
        <section className="preweb-vehicles-container order-2 min-w-0 lg:order-1">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Quản lý xe trên website</h2>
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setTab('visible')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${tab === 'visible' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                Đang hiển thị ({visible.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('coming_soon')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${tab === 'coming_soon' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                Sắp về ({comingSoon.length})
              </button>
            </div>
          </div>

          {tab === 'visible' && (
            <p className="mb-2 text-xs text-slate-500"><span className="font-semibold text-emerald-700">✓ Đã đăng Facebook</span> · Ô trống: chưa đánh dấu</p>
          )}

          {tab === 'visible' && (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={visible.map((v) => v.id)} strategy={rectSortingStrategy}>
                <div className="preweb-vehicles-grid" data-testid="preweb-vehicles-grid-visible">
                  {visible.length === 0 && (
                    <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-400">
                      Chưa có xe nào trong danh mục Đang hiển thị.
                    </div>
                  )}
                  {visible.map((v) => (
                    <SortableVehicleRow key={v.id} vehicle={v} images={covers[v.id]} publicPath={publicPaths[v.id]} onStatusChange={handleStatusChange} onOpenCover={setCoverVehicleId} onPreparePost={handlePreparePost} onTogglePosted={handleTogglePosted} postPreparing={postPreparing} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {tab === 'coming_soon' && (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={comingSoon.map((v) => v.id)} strategy={rectSortingStrategy}>
                <div className="preweb-vehicles-grid" data-testid="preweb-vehicles-grid-coming-soon">
                  {comingSoon.length === 0 && (
                    <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-400">
                      Chưa có xe nào trong danh mục Xe sắp về.
                    </div>
                  )}
                  {comingSoon.map((v) => (
                    <SortableVehicleRow key={v.id} vehicle={v} images={covers[v.id]} onStatusChange={handleStatusChange} onOpenCover={setCoverVehicleId} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          <p className="mt-3 text-xs text-slate-400">
            Kéo-thả để đổi thứ tự hiển thị trên website · Chuyển xe giữa Đang hiển thị và Sắp về mà không xoá dữ liệu xe.
          </p>
        </section>

        {/* ===== ① PREVIEW NHANH — phải trên desktop, đầu tiên trên mobile ===== */}
        <section className="order-1 lg:order-2">
          <PreWebQuickPreview sites={sites} defaultSiteUrl={PUBLIC_WEB_URL} />
        </section>
      </div>

      {mobileDraft && <MobileFacebookShareModal draft={mobileDraft} onClose={() => setMobileDraft(null)} />}

      {/* ===== Modal đổi ảnh đại diện ===== */}
      {coverVehicle && (
        <CoverPickerModal
          vehicle={coverVehicle}
          images={covers[coverVehicle.id] ?? []}
          onClose={() => setCoverVehicleId(null)}
          onPick={async (imageId) => {
            try {
              await publicWebService.setWebsiteCover(coverVehicle.id, imageId)
              await refreshCovers()
              showToast('success', 'Đã cập nhật website')
            } catch (err) {
              console.error('[PreWeb] set cover failed:', err)
              showToast('error', 'Không thể cập nhật — dữ liệu chưa thay đổi')
            }
          }}
        />
      )}

      {/* ===== Toast ===== */}
      {toast && (
        <div className={`fixed bottom-4 right-4 z-50 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${toast.kind === 'success' ? 'bg-slate-800' : 'bg-red-600'}`}>
          {toast.text}
        </div>
      )}
    </div>
  )
}


/** The second tap is intentional: navigator.share requires a fresh user gesture after the async photo fetch. */
function MobileFacebookShareModal({ draft, onClose }: { draft: MobileFacebookDraft; onClose: () => void }) {
  const [status, setStatus] = useState('')
  const [sharing, setSharing] = useState(false)
  const [copied, setCopied] = useState(false)
  const [showDownloads, setShowDownloads] = useState(false)
  const [shareError, setShareError] = useState('')
  const shareLock = useRef(false)
  const canShare = typeof navigator.share === 'function' && typeof navigator.canShare === 'function'
    ? navigator.canShare.bind(navigator) : undefined
  const android = isAndroidShareDevice(navigator)
  const compatibleFiles = android ? mobileCompatibleShareFiles(draft.files, 10, 50 * 1024 * 1024, true) : draft.files
  const payload = mobileSharePayload({ ...draft, files: compatibleFiles }, canShare)
  const fullPayload = compatibleFiles.length !== draft.files.length ? mobileSharePayload(draft, canShare) : null
  const singlePayload = mobileSharePayload({ ...draft, files: draft.files.slice(0, 1) }, canShare)
  const extraCount = draft.files.length - compatibleFiles.length
  const iosFallback = !android && draft.files.length > 10 ? mobileSharePayload({ ...draft, files: mobileCompatibleShareFiles(draft.files, 10, 50 * 1024 * 1024, true) }, canShare) : null

  function isCurrent() {
    const vehicle = useStore.getState().vehicles.find(v => v.id === draft.vehicleId)
    if (!vehicle?.isPublic || vehicle.status !== 'available' || vehicle.isComingSoon || mobileDraftExpired(draft)) {
      setStatus('Xe không còn hiển thị hoặc bản nháp đã hết hạn. Đóng cửa sổ và chuẩn bị bài mới.')
      return false
    }
    return true
  }

  async function handleCopy() {
    if (!isCurrent()) return
    try {
      await navigator.clipboard.writeText(draft.text)
      setCopied(true)
      setStatus('Đã sao chép nội dung. Bạn có thể dán vào Facebook hoặc ứng dụng khác.')
    } catch {
      setStatus('Không sao chép tự động được. Nhấn giữ nội dung bên dưới để sao chép thủ công.')
    }
  }

  async function handleShare(payload: ShareData | null) {
    if (shareLock.current || !isCurrent() || !payload) return
    shareLock.current = true
    setSharing(true)
    setStatus('')
    setShareError('')
    try {
      // Open the native sharesheet first, directly in the click handler.
      // Clipboard is a separate action; it must never block the file share.
      const result = navigator.share(payload)
      if (!copied) {
        // Best-effort only; some browsers block clipboard while sharing.
        try { void navigator.clipboard?.writeText(draft.text).then(() => setCopied(true), () => {}) } catch { /* clipboard is optional */ }
      }
      await result
      const sentCount = payload.files?.length ?? 0
      setStatus(`Đã gửi yêu cầu chia sẻ ${sentCount}/${draft.files.length} ảnh. Kiểm tra trong Facebook và dán nội dung.${sentCount < draft.files.length ? ' Các ảnh còn lại chưa được gửi; tải thêm nếu cần và đặt ảnh tìm xe ở cuối.' : ''}`)
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError' && /cancel|dismiss/i.test(error.message)) {
        setStatus('Bạn đã đóng bảng chia sẻ. Có thể thử lại.')
      } else {
        setShareError(error instanceof Error ? `${error.name}: ${error.message}` : 'Không rõ lỗi')
        setShowDownloads(true)
        setStatus('Trình duyệt chưa chuyển được ảnh. Thử chia sẻ 1 ảnh để kiểm tra hoặc tải từng ảnh bên dưới.')
      }
    } finally {
      shareLock.current = false
      setSharing(false)
    }
  }

  function handleOpenAndroidAssistant() {
    if (!isCurrent() || sharing) return
    try {
      const url = androidAssistantUrl(draft)
      setStatus('Nếu ứng dụng không mở, hãy cài VT AUTO Assistant trước. Hoặc dùng chia sẻ của trình duyệt bên dưới.')
      window.location.href = url
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Không mở được ứng dụng.')
    }
  }

  function handleDownload(file: File) {
    if (!isCurrent() || shareLock.current) return
    const url = URL.createObjectURL(file)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = file.name
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  return (
    <Modal open onClose={onClose} title="Đăng bài" subtitle={<span className="text-sm text-slate-500">{draft.name} · {draft.vehiclePhotoCount} ảnh xe + 1 ảnh tìm xe</span>} width="max-w-md">
      <div className="space-y-4 py-3">
        <p className="text-sm text-slate-600">
          {payload
            ? 'Sao chép nội dung trước, sau đó chia sẻ ảnh và chọn Facebook. Ảnh được gửi dưới dạng file thực; dán nội dung và kiểm tra đủ ảnh trước khi đăng.'
            : 'Trình duyệt này không hỗ trợ chia sẻ bộ ảnh trực tiếp. Bạn có thể tải từng ảnh hoặc dùng trình duyệt khác.'}
        </p>
        <button type="button" disabled={sharing} onClick={handleCopy} className="btn-secondary w-full">{copied ? 'Đã sao chép nội dung · Sao chép lại' : 'Sao chép nội dung'}</button>
        {android && <div className="space-y-2">
          <button type="button" disabled={sharing} onClick={handleOpenAndroidAssistant} className="btn-primary w-full">
            Mở VT AUTO Assistant · đủ {draft.files.length} ảnh
          </button>
          <p className="text-xs text-slate-500">Dùng VT AUTO Assistant 0.1.1 trở lên để nhận toàn bộ ảnh xe và ảnh tìm xe cuối cùng.</p>
        </div>}
        <button type="button" disabled={!payload || sharing} onClick={() => void handleShare(payload)} className="btn-primary flex w-full items-center justify-center gap-2 disabled:opacity-50">
          <Share2 size={18} /> {sharing ? 'Đang chia sẻ…' : `Chia sẻ ${compatibleFiles.length}${extraCount ? '/' + draft.files.length : ''} ảnh`}
        </button>
        {extraCount > 0 && <p className="text-xs text-slate-600">Để tương thích Android, mỗi lượt ưu tiên tối đa 10 ảnh / 50 MB. Còn {extraCount} ảnh chưa được gửi trong lượt này. Ảnh hướng dẫn ở cuối bộ chia sẻ; dùng Assistant để gửi đủ.</p>}
        {fullPayload && <button type="button" disabled={sharing} onClick={() => void handleShare(fullPayload)} className="btn-secondary w-full">Thử chia sẻ đủ {draft.files.length} ảnh</button>}
        {shareError && iosFallback && <button type="button" disabled={sharing} onClick={() => void handleShare(iosFallback)} className="btn-secondary w-full">Thử chia sẻ tối đa 10 ảnh</button>}
        {shareError && singlePayload && compatibleFiles.length > 1 && <button type="button" disabled={sharing} onClick={() => void handleShare(singlePayload)} className="btn-secondary w-full">Thử chia sẻ 1 ảnh</button>}
        {payload && <button type="button" disabled={sharing} onClick={() => setShowDownloads(value => !value)} className="btn-secondary w-full">
          {showDownloads ? 'Ẩn danh sách tải ảnh' : 'Tải từng ảnh (dự phòng)'}
        </button>}
        {(showDownloads || !payload) && <div className="grid grid-cols-3 gap-2">
          {draft.files.map((file, index) => <button key={file.name} type="button" disabled={sharing} onClick={() => handleDownload(file)} className="btn-secondary text-xs">{index === draft.files.length - 1 ? 'Ảnh tìm xe (cuối)' : `Ảnh ${index + 1}`}</button>)}
        </div>}
        {shareError && <p className="break-words text-xs text-slate-500">Lỗi chia sẻ: {shareError}</p>}
        {status && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{status}</p>}
        <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white p-3 font-sans text-sm leading-relaxed text-slate-800">{draft.text}</pre>
      </div>
    </Modal>
  )
}

function PreWebQuickPreview({
  sites,
  defaultSiteUrl,
}: {
  sites: ManagedSiteSummary[]
  defaultSiteUrl: string
}) {
  const [selectedId, setSelectedId] = useState<string>('primary')
  const [device, setDevice] = useState<'mobile' | 'desktop'>('mobile')
  const [previewUrl, setPreviewUrl] = useState<string>(defaultSiteUrl)
  const [refreshKey, setRefreshKey] = useState(0)

  const selectedSite = useMemo(
    () => (selectedId === 'primary' ? null : sites.find((s) => String(s.id) === selectedId) || null),
    [selectedId, sites],
  )

  useEffect(() => {
    let cancelled = false
    if (!selectedSite) {
      setPreviewUrl(defaultSiteUrl)
      return
    }
    void createSitePreviewUrl('admin', selectedSite, Boolean(selectedSite.isPrimaryVtAuto))
      .then((url) => {
        if (!cancelled) setPreviewUrl(url)
      })
      .catch(() => {
        if (!cancelled) setPreviewUrl(selectedSite.origin || defaultSiteUrl)
      })
    return () => {
      cancelled = true
    }
  }, [selectedSite, defaultSiteUrl])

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          aria-label="Chọn website xem trước"
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
        >
          <option value="primary">{sites.find(s => s.isPrimaryVtAuto)?.name || 'DXEHAN'} (Web chính)</option>
          {sites
            .filter((s) => !s.isPrimaryVtAuto)
            .map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
        </select>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${
                device === 'mobile' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <Smartphone size={12} />
              <span>Mobile</span>
            </button>
            <button
              type="button"
              onClick={() => setDevice('desktop')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${
                device === 'desktop' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <Monitor size={12} />
              <span>Desktop</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            title="Làm mới"
            className="inline-flex items-center rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={13} />
          </button>

          <a
            href={selectedSite?.origin || defaultSiteUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <ExternalLink size={12} />
            <span>Mở</span>
          </a>
        </div>
      </div>

      <div className="flex justify-center rounded-xl bg-slate-100 p-3">
        <div
          className={`${device === 'mobile' ? 'w-[375px] max-w-full' : 'w-full'} h-[540px] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-md transition-all`}
        >
          <iframe
            key={`${selectedId}-${refreshKey}-${previewUrl}`}
            src={previewUrl}
            title="Xem trước website"
            className="h-full w-full border-0"
          />
        </div>
      </div>
    </div>
  )
}



