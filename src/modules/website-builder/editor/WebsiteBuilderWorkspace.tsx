import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  Globe2,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Redo2,
  RotateCcw,
  Save,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react'
import { useAuthStore } from '../../../store/useAuthStore'
import BrandAppearancePanel from '../components/BrandAppearancePanel'
import BackgroundLibraryPanel from '../components/BackgroundLibraryPanel'
import DesignHistoryPanel from '../components/DesignHistoryPanel'
import ThemeTemplatesPanel from '../components/ThemeTemplatesPanel'
import WebsiteOverview from '../components/WebsiteOverview'
import LiveCanvas from '../canvas/LiveCanvas'
import PropertyInspector from '../inspector/PropertyInspector'
import LayerTree from '../layers/LayerTree'
import {
  BrandingConflictError,
  appendDesignHistoryLog,
  createBuilderPreviewUrl,
  extractBrandStateFromSite,
  extractDesignConfigFromSite,
  fetchBuilderSites,
  fetchSiteActivityHistory,
  getDesignHistoryLogs,
  saveBuilderSiteDesign,
  type BrandingConflictItem,
  type BuilderSiteSummary,
  type DesignActivityLogEntry,
} from '../services/builderApi'
import { useBuilderStore } from '../stores/useBuilderStore'
import type { BuilderTab } from '../types/builder'
import { DEFAULT_DESIGN_CONFIG } from '../types/builder'

interface WebsiteBuilderWorkspaceProps {
  mode: 'admin' | 'partner'
  initialSiteId?: string
  originFilter?: string
  hideSiteSwitcher?: boolean
  onDirtyChange?: (dirty: boolean) => void
  onSiteUpdated?: (site: BuilderSiteSummary) => void
}

const TABS: { id: BuilderTab; label: string; icon: typeof Globe2 }[] = [
  { id: 'overview', label: 'Tổng quan', icon: Globe2 },
  { id: 'brand', label: 'Thương hiệu & Màu', icon: Palette },
  { id: 'layout', label: 'Sửa bố cục trực quan', icon: Layers },
  { id: 'backgrounds', label: 'Ảnh nền', icon: ImageIcon },
  { id: 'presets', label: 'Mẫu giao diện', icon: Sparkles },
  { id: 'history', label: 'Lịch sử', icon: History },
]

export default function WebsiteBuilderWorkspace({
  mode,
  initialSiteId,
  originFilter,
  hideSiteSwitcher = false,
  onDirtyChange,
  onSiteUpdated,
}: WebsiteBuilderWorkspaceProps) {
  const currentUser = useAuthStore((s) => s.currentUser)
  const [sites, setSites] = useState<BuilderSiteSummary[]>([])
  const [selectedSiteId, setSelectedSiteId] = useState<string>(initialSiteId || '')
  const [loadingSites, setLoadingSites] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [conflictState, setConflictState] = useState<{
    message: string
    conflicts: BrandingConflictItem[]
    serverSite: BuilderSiteSummary['raw']
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveToast, setSaveToast] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [savedLogs, setSavedLogs] = useState<DesignActivityLogEntry[]>(() => getDesignHistoryLogs())
  const [showLayers, setShowLayers] = useState(true)
  const [showInspector, setShowInspector] = useState(true)
  const [leftWidth, setLeftWidth] = useState(248)
  const [rightWidth, setRightWidth] = useState(308)
  const dragRef = useRef<{ side: 'left' | 'right'; startX: number; startW: number } | null>(null)

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current
      if (!d) return
      const delta = e.clientX - d.startX
      if (d.side === 'left') {
        setLeftWidth(Math.min(380, Math.max(190, d.startW + delta)))
      } else {
        setRightWidth(Math.min(440, Math.max(260, d.startW - delta)))
      }
    }
    const onUp = () => {
      dragRef.current = null
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [])

  const selectedSite = useMemo(() => {
    if (selectedSiteId) return sites.find((s) => s.id === selectedSiteId) || null
    return hideSiteSwitcher || initialSiteId ? null : sites[0] || null
  }, [sites, selectedSiteId, hideSiteSwitcher, initialSiteId])

  const defaultBrand = useMemo(
    () =>
      selectedSite
        ? extractBrandStateFromSite(selectedSite.raw)
        : {
            name: '',
            tagline: '',
            logoUrl: '',
            logoHeight: 44,
            themePreset: 'default' as const,
            primaryColor: '#1f59a8',
            secondaryColor: '#14243e',
            accentColor: '#2684df',
            pageBackground: '#ffffff',
            footerBackground: '#14243e',
            bgHeaderUrl: '',
            bgHeaderOpacity: 100,
            bgDesktopUrl: '',
            bgMobileUrl: '',
            bgFooterUrl: '',
            bgOpacity: 100,
            bgSize: 'cover' as const,
            bgPosition: 'center' as const,
            bgOverlayColor: '#000000',
            bgOverlayOpacity: 0,
            bgBlur: 0,
            bgAttachment: 'scroll' as const,
            bgFooterOpacity: 100,
          },
    [selectedSite],
  )

  const store = useBuilderStore(defaultBrand, DEFAULT_DESIGN_CONFIG)

  useEffect(() => {
    onDirtyChange?.(store.isDirty)
  }, [store.isDirty, onDirtyChange])

  const lastPreviewRecoveryRef = useRef<number>(0)

  const loadPreviewToken = useCallback(
    async (site: BuilderSiteSummary) => {
      setLoadingPreview(true)
      try {
        const url = await createBuilderPreviewUrl(mode, site.raw)
        setPreviewUrl(url)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không tạo được bản xem trước')
      } finally {
        setLoadingPreview(false)
      }
    },
    [mode],
  )

  const handlePreviewAuthError = useCallback(() => {
    if (!selectedSite) return
    const now = Date.now()
    if (now - lastPreviewRecoveryRef.current < 15000) return
    lastPreviewRecoveryRef.current = now
    void loadPreviewToken(selectedSite)
  }, [selectedSite, loadPreviewToken])

  useEffect(() => {
    let cancelled = false
    setLoadingSites(true)
    setError(null)
    fetchBuilderSites(mode, originFilter)
      .then((list) => {
        if (cancelled) return
        setSites(list)
        if (list.length > 0) {
          const matched = initialSiteId ? list.find((s) => s.id === initialSiteId) : null
          const first = matched || (hideSiteSwitcher || initialSiteId ? null : list[0])
          if (first) {
            setSelectedSiteId(first.id)
            store.initFromSite(extractBrandStateFromSite(first.raw), extractDesignConfigFromSite(first.raw))
            loadPreviewToken(first)
            void fetchSiteActivityHistory(mode, first.id, first.name).then((logs) => {
              if (!cancelled) setSavedLogs(logs)
            })
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được danh sách website')
      })
      .finally(() => {
        if (!cancelled) setLoadingSites(false)
      })
    return () => {
      cancelled = true
    }
  }, [mode, initialSiteId, originFilter])

  const handleSelectSite = (id: string) => {
    const site = sites.find((s) => s.id === id)
    if (!site) return
    setSelectedSiteId(id)
    setConflictState(null)
    store.initFromSite(extractBrandStateFromSite(site.raw), extractDesignConfigFromSite(site.raw))
    loadPreviewToken(site)
    void fetchSiteActivityHistory(mode, site.id, site.name).then(setSavedLogs)
  }

  const handleSave = async (forceOverwrite = false) => {
    if (!selectedSite) return
    setSaving(true)
    setError(null)
    setConflictState(null)
    try {
      const { site: updated, autoMergedFields } = await saveBuilderSiteDesign(
        mode,
        selectedSite.raw,
        store.brand,
        store.designConfig,
        {
          baseUpdatedAt: selectedSite.updated_at,
          baseBranding: selectedSite.raw.branding as Record<string, unknown>,
          baseName: selectedSite.name,
          forceOverwrite,
        },
      )
      const nextUpdatedAt = (updated as unknown as { updated_at?: string }).updated_at
      setSites((prev) =>
        prev.map((s) => (s.id === selectedSite.id ? { ...s, name: updated.name, updated_at: nextUpdatedAt, raw: updated } : s)),
      )
      onSiteUpdated?.({
        ...selectedSite,
        name: updated.name,
        origin: updated.origin,
        updated_at: nextUpdatedAt,
        raw: updated,
      })
      store.markSaved()
      appendDesignHistoryLog({
        siteId: selectedSite.id,
        siteName: updated.name,
        actor: currentUser?.name || currentUser?.email || 'Admin',
        action: 'save',
        summary: `Lưu giao diện (${store.brand.themePreset})`,
      })
      void fetchSiteActivityHistory(mode, selectedSite.id, updated.name).then(setSavedLogs)
      setSaveToast(
        autoMergedFields.length > 0
          ? `Đã lưu & tự động hợp nhất thay đổi đồng thời (${autoMergedFields.join(', ')})`
          : 'Đã lưu và xuất bản giao diện thành công',
      )
      setTimeout(() => setSaveToast(null), 4000)
    } catch (err) {
      if (err instanceof BrandingConflictError) {
        setConflictState({ message: err.message, conflicts: err.conflicts, serverSite: err.serverSite })
      } else {
        setError(err instanceof Error ? err.message : 'Lưu giao diện thất bại')
      }
    } finally {
      setSaving(false)
    }
  }

  if (loadingSites) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 size={18} className="animate-spin text-blue-600" />
        <span>Đang tải studio thiết kế website...</span>
      </div>
    )
  }

  if (sites.length === 0 || !selectedSite) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <Globe2 size={32} className="mx-auto text-slate-300" />
        <h2 className="mt-3 text-base font-bold text-slate-900">
          {sites.length === 0 ? 'Chưa có website nào để thiết kế' : 'Không tìm thấy cấu hình website được yêu cầu'}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {sites.length === 0
            ? 'Hãy tạo hoặc kích hoạt website trong phần thêm website trước.'
            : 'Website này chưa có bản ghi thiết kế riêng trong hệ thống; hệ thống không tự ý chọn website đối tác khác.'}
        </p>
      </div>
    )
  }

  const siteLogs = savedLogs.filter((l) => !selectedSite || l.siteId === selectedSite.id)

  return (
    <div
      className={
        store.fullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-slate-50'
          : 'flex h-[calc(100vh-5.5rem)] min-h-[640px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm'
      }
    >
      {/* Top Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Sparkles size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-extrabold text-slate-900">Thiết kế website</h1>
              {store.isDirty && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  Chưa lưu
                </span>
              )}
            </div>
            {!hideSiteSwitcher && (
              <div className="flex items-center gap-2">
                <select
                  value={selectedSite?.id || ''}
                  onChange={(e) => handleSelectSite(e.target.value)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.isPrimaryVtAuto ? '(Gốc)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => store.setActiveTab(id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                store.activeTab === id ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* History + Save Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!store.canUndo}
            onClick={store.undo}
            title="Hoàn tác (Undo)"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            disabled={!store.canRedo}
            onClick={store.redo}
            title="Làm lại (Redo)"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <Redo2 size={14} />
          </button>
          <button
            type="button"
            onClick={store.resetAllDesign}
            title="Đặt lại toàn bộ bố cục về mặc định"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw size={13} />
            <span className="hidden xl:inline">Mặc định</span>
          </button>
          {store.isDirty && (
            <button
              type="button"
              onClick={store.discard}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <X size={13} />
              <span>Hủy thay đổi</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving || !store.isDirty}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            <span>{saving ? 'Đang lưu...' : 'Lưu & Xuất bản'}</span>
          </button>
        </div>
      </div>

      {/* Banners */}
      {conflictState && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <div>
            <span className="font-bold">Xung đột chỉnh sửa đồng thời: </span>
            <span>{conflictState.message}</span>
            {conflictState.conflicts.length > 0 && (
              <span className="ml-1 font-semibold">
                ({conflictState.conflicts.map((c) => c.field).join(', ')})
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const srv = conflictState.serverSite
                const srvUpdatedAt = (srv as unknown as { updated_at?: string }).updated_at
                setSites((prev) =>
                  prev.map((s) => (String(s.id) === String(srv.id) ? { ...s, name: srv.name, updated_at: srvUpdatedAt, raw: srv } : s)),
                )
                store.initFromSite(extractBrandStateFromSite(srv), extractDesignConfigFromSite(srv))
                setConflictState(null)
              }}
              className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
            >
              Tải bản mới nhất
            </button>
            <button
              type="button"
              onClick={() => void handleSave(true)}
              className="rounded-lg bg-amber-700 px-2.5 py-1 font-semibold text-white hover:bg-amber-800"
            >
              Ghi đè bằng bản của tôi
            </button>
          </div>
        </div>
      )}
      {error && (
        <div className="flex items-center justify-between border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          <div className="flex items-center gap-1.5">
            <AlertCircle size={14} />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="font-semibold hover:underline">
            Đóng
          </button>
        </div>
      )}
      {saveToast && (
        <div className="flex items-center gap-1.5 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">
          <Check size={14} />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Workspace Body */}
      <div className="flex flex-1 overflow-hidden">
        {store.activeTab === 'overview' ? (
          <div className="flex-1 overflow-y-auto bg-slate-50 p-5">
            <WebsiteOverview
              sites={sites}
              selectedSiteId={selectedSite?.id || ''}
              onSelectSite={handleSelectSite}
              onOpenEditor={(tab) => store.setActiveTab(tab)}
            />
          </div>
        ) : store.activeTab === 'layout' ? (
          /* 3-Panel Visual Layout Editor (Collapsible & Resizable) */
          <div className="flex flex-1 overflow-hidden">
            {!store.previewOnly && showLayers && (
              <>
                <div
                  className="hidden shrink-0 overflow-hidden border-r border-slate-200 lg:block"
                  style={{ width: `${leftWidth}px` }}
                >
                  <LayerTree
                    designConfig={store.designConfig}
                    activeDevice={store.activeDevice}
                    selectedElementId={store.selectedElementId}
                    onSelectElement={store.setSelectedElementId}
                    onHoverElement={store.setHoveredElementId}
                    onToggleHidden={(id, hidden) => store.updateElementStyle(id, { hidden }, store.activeDevice)}
                    onResetElement={(id) => store.resetElement(id, store.activeDevice)}
                    onReorderFooterColumns={store.reorderFooterColumns}
                    onReorderSections={store.reorderSections}
                  />
                </div>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  onPointerDown={(e) => {
                    dragRef.current = { side: 'left', startX: e.clientX, startW: leftWidth }
                  }}
                  title="Kéo để thay đổi độ rộng"
                  className="hidden w-1 cursor-col-resize bg-slate-200/60 transition-colors hover:bg-blue-400 lg:block"
                />
              </>
            )}

            <div className="min-w-0 flex-1 overflow-hidden">
              <LiveCanvas
                previewUrl={previewUrl}
                liveUrl={selectedSite?.origin || null}
                loadingPreview={loadingPreview}
                brand={store.brand}
                designConfig={store.designConfig}
                activeDevice={store.activeDevice}
                onChangeDevice={store.setActiveDevice}
                selectedElementId={store.selectedElementId}
                onSelectElement={(id) => {
                  store.setSelectedElementId(id)
                  setShowInspector(true)
                }}
                builderInteractive={true}
                previewOnly={store.previewOnly}
                onTogglePreviewOnly={() => store.setPreviewOnly((v) => !v)}
                fullscreen={store.fullscreen}
                onToggleFullscreen={() => store.setFullscreen((v) => !v)}
                zoom={store.zoom}
                onChangeZoom={store.setZoom}
                onRefreshPreview={() => selectedSite && loadPreviewToken(selectedSite)}
                onPreviewAuthError={handlePreviewAuthError}
                showLayers={showLayers}
                onToggleLayers={() => setShowLayers((v) => !v)}
                showInspector={showInspector}
                onToggleInspector={() => setShowInspector((v) => !v)}
              />
            </div>

            {!store.previewOnly && showInspector && (
              <>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  onPointerDown={(e) => {
                    dragRef.current = { side: 'right', startX: e.clientX, startW: rightWidth }
                  }}
                  title="Kéo để thay đổi độ rộng"
                  className="hidden w-1 cursor-col-resize bg-slate-200/60 transition-colors hover:bg-blue-400 lg:block"
                />
                <div
                  className="hidden shrink-0 overflow-hidden border-l border-slate-200 lg:block"
                  style={{ width: `${rightWidth}px` }}
                >
                  <PropertyInspector
                    designConfig={store.designConfig}
                    brand={store.brand}
                    activeDevice={store.activeDevice}
                    selectedElementId={store.selectedElementId}
                    onUpdateElement={store.updateElementStyle}
                    onResetElement={store.resetElement}
                    onResetSection={store.resetSection}
                    onChangeHeaderAlignment={store.setHeaderAlignment}
                    onUpdateCustomText={store.updateCustomText}
                  />
                </div>
              </>
            )}
          </div>
        ) : (
          /* 2-Panel Editor (Brand, Backgrounds, Templates, History + Live Preview) */
          <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[400px_minmax(0,1fr)]">
            <div className="overflow-y-auto border-r border-slate-200 bg-slate-50 p-4">
              {store.activeTab === 'brand' && selectedSite && (
                <BrandAppearancePanel
                  mode={mode}
                  siteId={selectedSite.id}
                  brand={store.brand}
                  onUpdateBrand={store.updateBrand}
                />
              )}
              {store.activeTab === 'backgrounds' && selectedSite && (
                <BackgroundLibraryPanel
                  mode={mode}
                  siteId={selectedSite.id}
                  brand={store.brand}
                  onUpdateBrand={store.updateBrand}
                />
              )}
              {store.activeTab === 'presets' && (
                <ThemeTemplatesPanel currentPreset={store.brand.themePreset} onApplyPreset={store.applyPreset} />
              )}
              {store.activeTab === 'history' && (
                <DesignHistoryPanel
                  sessionHistory={store.history}
                  historyIndex={store.historyIndex}
                  savedLogs={siteLogs}
                />
              )}
            </div>

            <div className="overflow-hidden">
              <LiveCanvas
                previewUrl={previewUrl}
                liveUrl={selectedSite?.origin || null}
                loadingPreview={loadingPreview}
                brand={store.brand}
                designConfig={store.designConfig}
                activeDevice={store.activeDevice}
                onChangeDevice={store.setActiveDevice}
                selectedElementId={store.selectedElementId}
                onSelectElement={store.setSelectedElementId}
                builderInteractive={false}
                previewOnly={store.previewOnly}
                onTogglePreviewOnly={() => store.setPreviewOnly((v) => !v)}
                fullscreen={store.fullscreen}
                onToggleFullscreen={() => store.setFullscreen((v) => !v)}
                zoom={store.zoom}
                onChangeZoom={store.setZoom}
                onRefreshPreview={() => selectedSite && loadPreviewToken(selectedSite)}
                onPreviewAuthError={handlePreviewAuthError}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
