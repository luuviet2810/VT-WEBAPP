import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BarChart3, ExternalLink, Globe2, GripVertical, Image as ImageIcon, Layers, Paintbrush, Plus, Users, X } from 'lucide-react'
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useStore } from '../store/useStore'
import WebsiteSettingsEditor from '../components/WebsiteSettingsEditor'
import WhiteLabelSitesEditor from '../components/WhiteLabelSitesEditor'
import WebsiteAnalyticsPanel from '../components/WebsiteAnalyticsPanel'
import * as publicWebService from '../services/publicWeb.service'
import type { VehicleImageRow } from '../services/vehicleMedia.service'
import { formatKRW, mileageLabel } from '../public/format'
import type { Vehicle } from '../types'
import { fetchBuilderSites, type BuilderSiteSummary } from '../modules/website-builder/services/builderApi'
import PreWebVisualPreviewPanel from './PreWebVisualPreviewPanel'

const WebsiteBuilderWorkspace = lazy(() => import('../modules/website-builder/editor/WebsiteBuilderWorkspace'))

/**
 * PRE-WEB — Phase 2.
 *  ① Preview: Public Web THẬT qua iframe (Mobile/Desktop, Làm mới, Mở website)
 *  ② Quản lý xe trên website: bật/tắt is_public, kéo-thả public_sort_order,
 *     xem/đổi ảnh đại diện nhóm 'website'. Lưu ngay vào DB, toast xác nhận.
 * Mutation giới hạn: vehicles.is_public, vehicles.public_sort_order
 * (qua store.updateVehicle) và vehicle_images.sort_order (publicWeb.service).
 */
const PUBLIC_WEB_URL = (() => {
  const configured = (import.meta.env.VITE_PUBLIC_WEB_URL || '').trim()
  if (configured) {
    try {
      const parsed = new URL(configured, window.location.origin)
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
    : 'https://vtautocustomer.vercel.app'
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
  onStatusChange,
  onOpenCover,
}: {
  vehicle: Vehicle
  images?: VehicleImageRow[]
  onStatusChange: (id: string, status: WebStatus) => void
  onOpenCover: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: v.id })
  return (
    <VehicleRowInner
      vehicle={v}
      images={images}
      onStatusChange={onStatusChange}
      onOpenCover={onOpenCover}
      dragProps={{ attributes, listeners, setNodeRef, transform, transition, isDragging }}
    />
  )
}

function VehicleRowInner({
  vehicle: v,
  images,
  onStatusChange,
  onOpenCover,
  dragProps,
}: {
  vehicle: Vehicle
  images?: VehicleImageRow[]
  onStatusChange: (id: string, status: WebStatus) => void
  onOpenCover: (id: string) => void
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

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenCover(v.id)}
              className="whitespace-nowrap rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:border-brand-300 hover:text-brand-600"
            >
              Ảnh đại diện
            </button>
            {v.isPublic && (
              <a
                href={`${PUBLIC_WEB_URL}/xe/${v.id}`}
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
  const [sites, setSites] = useState<BuilderSiteSummary[]>([])
  const [loadingSites, setLoadingSites] = useState(true)
  const [builderDirty, setBuilderDirty] = useState(false)
  const [analyticsSiteKey, setAnalyticsSiteKey] = useState<string>('all')

  const reloadSites = useCallback(async () => {
    try {
      const list = await fetchBuilderSites('admin')
      setSites(list)
      return list
    } catch {
      return []
    } finally {
      setLoadingSites(false)
    }
  }, [])

  useEffect(() => {
    void reloadSites()
  }, [reloadSites])

  const primarySite = useMemo(
    () => sites.find((s) => s.isPrimaryVtAuto) || null,
    [sites],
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
    return rawTab
  }, [rawTab, partnerSites])

  const activeSection = searchParams.get('section') === 'partner' ? 'partner' : 'design'

  const switchTab = (nextTab: string, nextSection?: 'design' | 'partner') => {
    if (nextTab === activeTab && (!nextSection || nextSection === activeSection)) return
    if (builderDirty && !window.confirm('Bạn có thay đổi giao diện chưa lưu. Chuyển tab sẽ hủy các thay đổi chưa lưu này. Tiếp tục?')) {
      return
    }
    setBuilderDirty(false)
    const params = new URLSearchParams()
    params.set('tab', nextTab)
    if (nextTab.startsWith('site:') && nextSection) {
      params.set('section', nextSection)
    }
    setSearchParams(params, { replace: false })
  }

  const activePartnerSite = useMemo(() => {
    if (!activeTab.startsWith('site:')) return null
    const id = activeTab.slice(5)
    return partnerSites.find((s) => s.id === id) || null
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
                Trung tâm quản lý xe hiển thị, thiết kế giao diện & đối tác website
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
            onClick={() => switchTab('analytics')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'analytics'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <BarChart3 size={14} />
            <span>Thống kê</span>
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
            <Paintbrush size={14} />
            <span>Web chính</span>
          </button>

          {partnerSites.map((site) => {
            const tabKey = `site:${site.id}`
            const isSelected = activeTab === tabKey
            return (
              <button
                key={site.id}
                type="button"
                onClick={() => switchTab(tabKey, 'design')}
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
        <PreWebVehicleManager
          sites={sites}
          onSiteSaved={(updated) => {
            setSites((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
          }}
        />
      )}

      {activeTab === 'analytics' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Phạm vi thống kê website</h2>
              <p className="text-xs text-slate-500">Xem tổng hợp tất cả website hoặc chọn từng website để theo dõi riêng.</p>
            </div>
            <select
              value={analyticsSiteKey}
              onChange={(e) => setAnalyticsSiteKey(e.target.value)}
              aria-label="Chọn website thống kê"
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none"
            >
              <option value="all">Tất cả website (So sánh)</option>
              <option value="vtauto">VT AUTO (Web chính)</option>
              {partnerSites.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name} ({s.origin || s.brand_key})
                </option>
              ))}
            </select>
          </div>
          <WebsiteAnalyticsPanel
            endpointBase={`/api/branding/analytics?siteKey=${encodeURIComponent(analyticsSiteKey)}`}
            title={
              analyticsSiteKey === 'all'
                ? 'Thống kê tổng hợp tất cả website'
                : analyticsSiteKey === 'vtauto'
                  ? 'Thống kê — VT AUTO (Web chính)'
                  : `Thống kê — ${partnerSites.find((s) => String(s.id) === analyticsSiteKey)?.name || 'Website đối tác'}`
            }
          />
        </div>
      )}

      {activeTab === 'main' && (
        <Suspense fallback={<div className="p-8 text-sm text-slate-500">Đang tải trình thiết kế Web chính...</div>}>
          {loadingSites ? (
            <div className="p-8 text-sm text-slate-500">Đang tải cấu hình website...</div>
          ) : primarySite ? (
            <div className="space-y-6">
              <WebsiteBuilderWorkspace
                key={`builder-${primarySite.id}`}
                mode="admin"
                initialSiteId={primarySite.id}
                hideSiteSwitcher
                onDirtyChange={setBuilderDirty}
                onSiteUpdated={(updated) =>
                  setSites((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
                }
              />
              <WebsiteSettingsEditor />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900">
                <div className="font-bold">VT AUTO — Web chính (Cấu hình gốc Classic Navy)</div>
                <p className="mt-1 text-blue-800">
                  Website chính <strong>VT AUTO</strong> đang sử dụng cấu hình gốc từ bảng thông tin website công khai (không dùng bản ghi của website đối tác).
                  Bạn có thể xem trước website thật và cập nhật thông tin liên hệ / footer bên dưới.
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
                  <span className="text-xs font-bold text-slate-700">Xem trước Web chính VT AUTO (Chỉ đọc)</span>
                  <a
                    href={PUBLIC_WEB_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1 text-xs font-semibold text-white hover:opacity-90"
                  >
                    <ExternalLink size={12} /> Mở website VT AUTO
                  </a>
                </div>
                <div className="bg-slate-100 p-4">
                  <div className="mx-auto h-[620px] max-w-[1200px] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-lg">
                    <iframe src={PUBLIC_WEB_URL} title="VT AUTO Main Website Preview" className="h-full w-full border-0" />
                  </div>
                </div>
              </div>
              <WebsiteSettingsEditor />
            </div>
          )}
        </Suspense>
      )}

      {activeTab.startsWith('site:') && (
        <div className="space-y-4">
          {activePartnerSite ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">Web {activePartnerSite.name}</span>
                  {activePartnerSite.origin && (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {activePartnerSite.origin}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => switchTab(activeTab, 'design')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeSection === 'design' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Paintbrush size={13} />
                    <span>Thiết kế & Nội dung</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab(activeTab, 'partner')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeSection === 'partner' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Users size={13} />
                    <span>Quản lý đối tác</span>
                  </button>
                </div>
              </div>

              {activeSection === 'design' ? (
                <Suspense fallback={<div className="p-8 text-sm text-slate-500">Đang tải trình thiết kế website...</div>}>
                  <WebsiteBuilderWorkspace
                    key={`builder-${activePartnerSite.id}`}
                    mode="admin"
                    initialSiteId={activePartnerSite.id}
                    hideSiteSwitcher
                    onDirtyChange={setBuilderDirty}
                    onSiteUpdated={(updated) =>
                      setSites((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
                    }
                  />
                </Suspense>
              ) : (
                <WhiteLabelSitesEditor
                  key={`partner-${activePartnerSite.id}`}
                  embedded
                  hideSiteList
                  forcedSiteId={activePartnerSite.id}
                  initialTab="settings"
                  onSiteUpdated={() => void reloadSites()}
                />
              )}
            </>
          ) : loadingSites ? (
            <div className="p-8 text-sm text-slate-500">Đang tải thông tin website đối tác...</div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Không tìm thấy website đối tác này.
            </div>
          )}
        </div>
      )}

      {activeTab === 'new' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Thêm website đối tác mới</h2>
            <p className="text-xs text-slate-500">
              Tạo website đối tác mới, sau khi lưu sẽ tự động mở tab quản lý riêng cho website này.
            </p>
          </div>
          <WhiteLabelSitesEditor
            embedded
            hideSiteList
            forcedSiteId="new"
            initialTab="branding"
            onSiteCreated={(created) => {
              void reloadSites().then(() => {
                switchTab(`site:${created.id}`, 'partner')
              })
            }}
          />
        </div>
      )}
    </div>
  )
}

function PreWebVehicleManager({
  sites,
  onSiteSaved,
}: {
  sites: BuilderSiteSummary[]
  onSiteSaved: (updated: BuilderSiteSummary) => void
}) {
  const vehicles = useStore((s) => s.vehicles)
  const updateVehicle = useStore((s) => s.updateVehicle)
  const { toast, showToast } = useToast()

  const [tab, setTab] = useState<ListTab>('visible')
  const [covers, setCovers] = useState<Record<string, VehicleImageRow[]>>({})
  const [coverVehicleId, setCoverVehicleId] = useState<string | null>(null)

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
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={visible.map((v) => v.id)} strategy={rectSortingStrategy}>
                <div className="preweb-vehicles-grid" data-testid="preweb-vehicles-grid-visible">
                  {visible.length === 0 && (
                    <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-400">
                      Chưa có xe nào trong danh mục Đang hiển thị.
                    </div>
                  )}
                  {visible.map((v) => (
                    <SortableVehicleRow key={v.id} vehicle={v} images={covers[v.id]} onStatusChange={handleStatusChange} onOpenCover={setCoverVehicleId} />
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

        {/* ===== ① PREVIEW & VISUAL EDITOR — phải trên desktop, đầu tiên trên mobile ===== */}
        <section className="order-1 lg:order-2">
          <PreWebVisualPreviewPanel
            sites={sites}
            defaultSiteUrl={PUBLIC_WEB_URL}
            onSiteSaved={onSiteSaved}
          />
        </section>
      </div>

      {/* ===== Thông tin website (Footer/Bubble của Public Web) ===== */}
      <div className="mt-6">
        <WebsiteSettingsEditor />
      </div>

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
