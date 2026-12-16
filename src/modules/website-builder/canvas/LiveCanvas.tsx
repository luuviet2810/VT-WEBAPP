import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ExternalLink,
  Eye,
  Maximize2,
  Minimize2,
  Monitor,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Smartphone,
  Tablet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type { BuilderDevice, ElementId, WebsiteDesignConfig } from '../types/builder'
import type { BuilderBrandState } from '../services/builderApi'

interface LiveCanvasProps {
  previewUrl: string | null
  liveUrl: string | null
  loadingPreview: boolean
  brand: BuilderBrandState
  designConfig: WebsiteDesignConfig
  activeDevice: BuilderDevice
  onChangeDevice: (d: BuilderDevice) => void
  selectedElementId: ElementId | null
  onSelectElement: (id: ElementId) => void
  builderInteractive: boolean
  previewOnly: boolean
  onTogglePreviewOnly: () => void
  fullscreen: boolean
  onToggleFullscreen: () => void
  zoom: number | 'fit'
  onChangeZoom: (z: number | 'fit') => void
  onRefreshPreview: () => void
  onPreviewAuthError?: () => void
  showLayers?: boolean
  onToggleLayers?: () => void
  showInspector?: boolean
  onToggleInspector?: () => void
}

const DEVICE_DIMENSIONS: Record<BuilderDevice, { width: number; height: number; label: string }> = {
  desktop: { width: 1280, height: 820, label: 'Desktop 1280px' },
  tablet: { width: 768, height: 920, label: 'Tablet 768px' },
  mobile: { width: 390, height: 800, label: 'Mobile 390px' },
}

export default function LiveCanvas({
  previewUrl,
  liveUrl,
  loadingPreview,
  brand,
  designConfig,
  activeDevice,
  onChangeDevice,
  selectedElementId,
  onSelectElement,
  builderInteractive,
  previewOnly,
  onTogglePreviewOnly,
  fullscreen,
  onToggleFullscreen,
  zoom,
  onChangeZoom,
  onRefreshPreview,
  onPreviewAuthError,
  showLayers,
  onToggleLayers,
  showInspector,
  onToggleInspector,
}: LiveCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [containerSize, setContainerSize] = useState({ width: 960, height: 700 })
  const [iframeReady, setIframeReady] = useState(false)

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => {
      setContainerSize({ width: el.clientWidth, height: el.clientHeight })
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const deviceDim = DEVICE_DIMENSIONS[activeDevice]

  const effectiveScale = useMemo(() => {
    if (typeof zoom === 'number') return zoom
    const availW = Math.max(280, containerSize.width - 32)
    const scaleW = availW / deviceDim.width
    return Math.min(1, Math.max(0.35, scaleW))
  }, [zoom, containerSize.width, deviceDim.width])

  const sendSyncMessages = () => {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    const targetOrigin = window.location.origin
    win.postMessage(
      {
        type: 'vt:preview-branding',
        branding: {
          siteName: brand.name || undefined,
          tagline: brand.tagline || null,
          slogan: brand.tagline || null,
          logoUrl: brand.logoUrl || null,
          logoHeight: brand.logoHeight,
          themePreset: brand.themePreset,
          primaryColor: brand.primaryColor,
          themeSecondaryColor: brand.secondaryColor,
          themeAccentColor: brand.accentColor,
          themePageBackground: brand.pageBackground,
          themeFooterBackground: brand.footerBackground,
          bgHeaderUrl: brand.bgHeaderUrl || null,
          bgHeaderOpacity: brand.bgHeaderOpacity,
          bgDesktopUrl: brand.bgDesktopUrl || null,
          bgMobileUrl: brand.bgMobileUrl || null,
          bgFooterUrl: brand.bgFooterUrl || null,
          bgOpacity: brand.bgOpacity,
          bgSize: brand.bgSize,
          bgPosition: brand.bgPosition,
          bgOverlayColor: brand.bgOverlayColor,
          bgOverlayOpacity: brand.bgOverlayOpacity,
          bgBlur: brand.bgBlur,
          bgAttachment: brand.bgAttachment,
          bgFooterOpacity: brand.bgFooterOpacity,
          designConfig,
        },
      },
      targetOrigin,
    )

    win.postMessage(
      {
        type: 'vt:builder-mode',
        enabled: builderInteractive && !previewOnly,
        selectedElementId,
        device: activeDevice,
      },
      targetOrigin,
    )
  }

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (!event.data || typeof event.data !== 'object') return
      if (event.data.type === 'vt:preview-ready') {
        setIframeReady(true)
        sendSyncMessages()
      } else if (event.data.type === 'vt:preview-error') {
        setIframeReady(false)
        onPreviewAuthError?.()
      } else if (event.data.type === 'vt:element-select' && typeof event.data.elementId === 'string') {
        onSelectElement(event.data.elementId as ElementId)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  })

  useEffect(() => {
    if (iframeReady) sendSyncMessages()
  }, [brand, designConfig, activeDevice, selectedElementId, builderInteractive, previewOnly, iframeReady])

  const scaledW = Math.round(deviceDim.width * effectiveScale)
  const scaledH = Math.round(deviceDim.height * effectiveScale)

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-100">
      {/* Canvas Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
        {/* Left sidebar toggle + Device switcher */}
        <div className="flex items-center gap-1.5">
          {onToggleLayers && (
            <button
              type="button"
              onClick={onToggleLayers}
              title={showLayers ? 'Ẩn cây thành phần' : 'Hiện cây thành phần'}
              className={`hidden rounded-lg border p-1.5 transition-colors lg:inline-flex ${
                showLayers ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <PanelLeft size={14} />
            </button>
          )}
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'desktop', icon: Monitor, label: 'Desktop' },
                { id: 'tablet', icon: Tablet, label: 'Tablet' },
                { id: 'mobile', icon: Smartphone, label: 'Mobile' },
              ] as const
            ).map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeDevice(id)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  activeDevice === id ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon size={14} />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Zoom & Viewport badge */}
        <div className="flex items-center gap-1.5 text-xs text-slate-600">
          <span className="hidden rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-600 lg:inline">
            {deviceDim.label}
          </span>
          <button
            type="button"
            title="Thu nhỏ"
            onClick={() => onChangeZoom(Math.max(0.35, Number((effectiveScale - 0.1).toFixed(2))))}
            className="rounded-md border border-slate-200 bg-white p-1.5 hover:bg-slate-50"
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            onClick={() => onChangeZoom('fit')}
            className={`rounded-md border px-2 py-1 text-xs font-semibold ${
              zoom === 'fit' ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {Math.round(effectiveScale * 100)}%
          </button>
          <button
            type="button"
            title="Phóng to"
            onClick={() => onChangeZoom(Math.min(1, Number((effectiveScale + 0.1).toFixed(2))))}
            className="rounded-md border border-slate-200 bg-white p-1.5 hover:bg-slate-50"
          >
            <ZoomIn size={13} />
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePreviewOnly}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              previewOnly
                ? 'border-blue-300 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Eye size={13} />
            <span className="hidden md:inline">{previewOnly ? 'Đang xem thử' : 'Xem thử'}</span>
          </button>
          <button
            type="button"
            title="Tải lại khung xem trước"
            onClick={() => {
              setIframeReady(false)
              onRefreshPreview()
            }}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw size={14} />
          </button>
          <button
            type="button"
            title={fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            onClick={onToggleFullscreen}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
          >
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          {liveUrl && (
            <a
              href={liveUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink size={13} />
              <span className="hidden lg:inline">Mở web thật</span>
            </a>
          )}
          {onToggleInspector && (
            <button
              type="button"
              onClick={onToggleInspector}
              title={showInspector ? 'Ẩn bảng thuộc tính' : 'Hiện bảng thuộc tính'}
              className={`hidden rounded-lg border p-1.5 transition-colors lg:inline-flex ${
                showInspector ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <PanelRight size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Scaled Viewport Area */}
      <div ref={containerRef} className="relative flex flex-1 items-start justify-center overflow-auto p-4">
        {loadingPreview || !previewUrl ? (
          <div className="flex flex-col items-center gap-2 text-sm text-slate-500">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            <span>Đang khởi tạo bản xem trước trực tiếp...</span>
          </div>
        ) : (
          <div
            className="relative overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xl transition-all duration-150"
            style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
          >
            <iframe
              ref={iframeRef}
              key={previewUrl}
              src={previewUrl}
              title="Website Builder Live Preview"
              onLoad={() => sendSyncMessages()}
              style={{
                width: `${deviceDim.width}px`,
                height: `${deviceDim.height}px`,
                transform: `scale(${effectiveScale})`,
                transformOrigin: 'top left',
                border: '0',
              }}
            />
          </div>
        )}
      </div>
    </div>
  )
}
