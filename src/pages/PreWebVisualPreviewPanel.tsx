import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, Eye, Loader2, Paintbrush, PanelRight, RefreshCw, Save, X } from 'lucide-react'
import LiveCanvas from '../modules/website-builder/canvas/LiveCanvas'
import PropertyInspector from '../modules/website-builder/inspector/PropertyInspector'
import {
  createBuilderPreviewUrl,
  extractBrandStateFromSite,
  extractDesignConfigFromSite,
  saveBuilderSiteDesign,
  type BuilderSiteSummary,
} from '../modules/website-builder/services/builderApi'
import { useBuilderStore } from '../modules/website-builder/stores/useBuilderStore'
import { DEFAULT_DESIGN_CONFIG } from '../modules/website-builder/types/builder'

interface PreWebVisualPreviewPanelProps {
  sites: BuilderSiteSummary[]
  defaultSiteUrl: string
  onSiteSaved?: (updated: BuilderSiteSummary) => void
}

export default function PreWebVisualPreviewPanel({
  sites,
  defaultSiteUrl,
  onSiteSaved,
}: PreWebVisualPreviewPanelProps) {
  const [selectedSiteId, setSelectedSiteId] = useState<string>(() => {
    const primary = sites.find((s) => s.isPrimaryVtAuto) || sites[0]
    return primary?.id || ''
  })
  const [editMode, setEditMode] = useState(false)
  const [showInspector, setShowInspector] = useState(true)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const lastRecoveryRef = useRef(0)

  useEffect(() => {
    if (!selectedSiteId && sites.length > 0) {
      const primary = sites.find((s) => s.isPrimaryVtAuto) || sites[0]
      setSelectedSiteId(primary.id)
    }
  }, [sites, selectedSiteId])

  const selectedSite = useMemo(
    () => sites.find((s) => s.id === selectedSiteId) || sites[0] || null,
    [sites, selectedSiteId],
  )

  const initialBrand = useMemo(
    () =>
      selectedSite
        ? extractBrandStateFromSite(selectedSite.raw)
        : {
            name: 'VT AUTO',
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

  const store = useBuilderStore(initialBrand, DEFAULT_DESIGN_CONFIG)

  const loadToken = useCallback(async (site: BuilderSiteSummary) => {
    setLoadingPreview(true)
    setError(null)
    try {
      const url = await createBuilderPreviewUrl('admin', site.raw)
      setPreviewUrl(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được bản xem trước')
    } finally {
      setLoadingPreview(false)
    }
  }, [])

  useEffect(() => {
    if (!selectedSite) return
    store.initFromSite(extractBrandStateFromSite(selectedSite.raw), extractDesignConfigFromSite(selectedSite.raw))
    void loadToken(selectedSite)
  }, [selectedSite?.id])

  const handleRecovery = useCallback(() => {
    if (!selectedSite) return
    const now = Date.now()
    if (now - lastRecoveryRef.current < 15000) return
    lastRecoveryRef.current = now
    void loadToken(selectedSite)
  }, [selectedSite, loadToken])

  const handleSave = async () => {
    if (!selectedSite) return
    setSaving(true)
    setError(null)
    try {
      const { site: updated } = await saveBuilderSiteDesign(
        'admin',
        selectedSite.raw,
        store.brand,
        store.designConfig,
        {
          baseUpdatedAt: selectedSite.updated_at,
          baseBranding: selectedSite.raw.branding as Record<string, unknown>,
          baseName: selectedSite.name,
        },
      )
      store.markSaved()
      onSiteSaved?.({
        ...selectedSite,
        name: updated.name,
        origin: updated.origin,
        updated_at: (updated as unknown as { updated_at?: string }).updated_at,
        raw: updated,
      })
      setToast('Đã lưu thiết kế website')
      setTimeout(() => setToast(null), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu thất bại')
    } finally {
      setSaving(false)
    }
  }

  const liveUrl = selectedSite?.origin || defaultSiteUrl

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Preview website</h2>
          {sites.length > 0 && (
            <select
              value={selectedSite?.id || ''}
              onChange={(e) => {
                if (store.isDirty && !window.confirm('Bạn có thay đổi chưa lưu. Chuyển website sẽ hủy thay đổi này?')) return
                setSelectedSiteId(e.target.value)
              }}
              aria-label="Chọn website xem trước"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700"
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.isPrimaryVtAuto ? '(Web chính)' : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setEditMode(false)}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                !editMode ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Eye size={13} /> Xem trước
            </button>
            <button
              type="button"
              onClick={() => setEditMode(true)}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                editMode ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Paintbrush size={13} /> Chỉnh sửa trực quan
            </button>
          </div>

          {editMode && store.isDirty && (
            <>
              <button
                type="button"
                onClick={store.discard}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <X size={13} /> Hủy
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                Lưu giao diện
              </button>
            </>
          )}

          {!editMode && (
            <button
              type="button"
              className="btn-secondary flex items-center gap-1.5 !py-1 text-xs"
              onClick={() => selectedSite && void loadToken(selectedSite)}
              title="Tải lại preview"
            >
              <RefreshCw size={13} /> Làm mới
            </button>
          )}

          {editMode && (
            <button
              type="button"
              onClick={() => setShowInspector((v) => !v)}
              title={showInspector ? 'Ẩn bảng thuộc tính' : 'Hiện bảng thuộc tính'}
              className={`rounded-lg border p-1.5 ${
                showInspector ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <PanelRight size={14} />
            </button>
          )}

          <a className="btn-primary flex items-center gap-1.5 !py-1 text-xs" href={liveUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={13} /> Mở website
          </a>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="flex h-[760px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-w-0 flex-1 overflow-hidden">
          <LiveCanvas
            previewUrl={previewUrl || (defaultSiteUrl ? `${defaultSiteUrl}` : null)}
            liveUrl={liveUrl}
            loadingPreview={loadingPreview}
            brand={store.brand}
            designConfig={store.designConfig}
            activeDevice={store.activeDevice}
            onChangeDevice={store.setActiveDevice}
            selectedElementId={store.selectedElementId}
            onSelectElement={(id) => {
              store.setSelectedElementId(id)
              if (editMode) setShowInspector(true)
            }}
            builderInteractive={editMode}
            previewOnly={!editMode}
            onTogglePreviewOnly={() => setEditMode((v) => !v)}
            fullscreen={store.fullscreen}
            onToggleFullscreen={() => store.setFullscreen((v) => !v)}
            zoom={store.zoom}
            onChangeZoom={store.setZoom}
            onRefreshPreview={() => selectedSite && void loadToken(selectedSite)}
            onPreviewAuthError={handleRecovery}
          />
        </div>
        {editMode && showInspector && (
          <div className="hidden w-[290px] shrink-0 overflow-hidden border-l border-slate-200 xl:block">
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
        )}
      </div>
    </div>
  )
}
