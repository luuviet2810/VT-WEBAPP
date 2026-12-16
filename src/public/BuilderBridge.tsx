import { createContext, useContext, useEffect, useState, type CSSProperties } from 'react'
import { useBranding } from './SiteSettingsContext'
import type { BuilderDevice, ElementId } from '../modules/website-builder/types/builder'
import { elementPropsToCss, resolveElementProps } from '../modules/website-builder/utils/designConfig'

interface BuilderPreviewState {
  enabled: boolean
  selectedElementId: ElementId | null
  device: BuilderDevice | null
}

const BuilderPreviewContext = createContext<BuilderPreviewState>({
  enabled: false,
  selectedElementId: null,
  device: null,
})

function detectViewportDevice(): BuilderDevice {
  if (typeof window === 'undefined') return 'desktop'
  if (window.innerWidth < 640) return 'mobile'
  if (window.innerWidth < 1024) return 'tablet'
  return 'desktop'
}

export function BuilderPreviewProvider({ children }: { children: React.ReactNode }) {
  const { isPreview } = useBranding()
  const [state, setState] = useState<BuilderPreviewState>({
    enabled: false,
    selectedElementId: null,
    device: null,
  })
  const [hoveredId, setHoveredId] = useState<ElementId | null>(null)
  const [hoverRect, setHoverRect] = useState<DOMRect | null>(null)
  const [selectRect, setSelectRect] = useState<DOMRect | null>(null)

  useEffect(() => {
    if (!isPreview) return
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const msg = event.data
      if (!msg || typeof msg !== 'object' || msg.type !== 'vt:builder-mode') return
      setState({
        enabled: Boolean(msg.enabled),
        selectedElementId: typeof msg.selectedElementId === 'string' ? (msg.selectedElementId as ElementId) : null,
        device:
          msg.device === 'desktop' || msg.device === 'tablet' || msg.device === 'mobile'
            ? msg.device
            : null,
      })
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [isPreview])

  useEffect(() => {
    if (!isPreview || !state.enabled) {
      setHoverRect(null)
      setSelectRect(null)
      return
    }

    const updateRects = () => {
      if (state.selectedElementId) {
        const el = document.querySelector(`[data-wb-id="${state.selectedElementId}"]`)
        setSelectRect(el ? el.getBoundingClientRect() : null)
      } else {
        setSelectRect(null)
      }
      if (hoveredId && hoveredId !== state.selectedElementId) {
        const el = document.querySelector(`[data-wb-id="${hoveredId}"]`)
        setHoverRect(el ? el.getBoundingClientRect() : null)
      } else {
        setHoverRect(null)
      }
    }

    updateRects()
    const onMouseMove = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.('[data-wb-id]') as HTMLElement | null
      const id = target?.getAttribute('data-wb-id') as ElementId | null
      setHoveredId(id || null)
    }
    const onClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.('[data-wb-id]') as HTMLElement | null
      if (!target) return
      const id = target.getAttribute('data-wb-id') as ElementId | null
      if (!id) return
      e.preventDefault()
      e.stopPropagation()
      try {
        window.parent.postMessage({ type: 'vt:element-select', elementId: id }, window.location.origin)
      } catch { /* ignore */ }
    }

    document.addEventListener('mousemove', onMouseMove, true)
    document.addEventListener('click', onClick, true)
    window.addEventListener('scroll', updateRects, true)
    window.addEventListener('resize', updateRects)
    const timer = setInterval(updateRects, 250)
    return () => {
      document.removeEventListener('mousemove', onMouseMove, true)
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('scroll', updateRects, true)
      window.removeEventListener('resize', updateRects)
      clearInterval(timer)
    }
  }, [isPreview, state.enabled, state.selectedElementId, hoveredId])

  return (
    <BuilderPreviewContext.Provider value={state}>
      {children}
      {isPreview && state.enabled && hoverRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[90] border-2 border-dashed border-sky-500/80 transition-all duration-75"
          style={{
            top: hoverRect.top,
            left: hoverRect.left,
            width: hoverRect.width,
            height: hoverRect.height,
          }}
        >
          <span className="absolute -top-5 left-0 rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            {hoveredId}
          </span>
        </div>
      )}
      {isPreview && state.enabled && selectRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[95] border-2 border-blue-600 shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
          style={{
            top: selectRect.top,
            left: selectRect.left,
            width: selectRect.width,
            height: selectRect.height,
          }}
        >
          <span className="absolute -top-5 left-0 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
            {state.selectedElementId}
          </span>
        </div>
      )}
    </BuilderPreviewContext.Provider>
  )
}

export function useBuilderElementStyle(id: ElementId): CSSProperties {
  const { theme } = useBranding()
  const preview = useContext(BuilderPreviewContext)
  const [viewportDevice, setViewportDevice] = useState<BuilderDevice>(detectViewportDevice)

  useEffect(() => {
    const onResize = () => setViewportDevice(detectViewportDevice())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const device = preview.device || viewportDevice
  const props = resolveElementProps(theme.designConfig, id, device)
  return elementPropsToCss(props)
}

export function useDesignCustomText() {
  const { theme } = useBranding()
  return theme.designConfig.layout.customText || {}
}
