import { useCallback, useMemo, useState } from 'react'
import { THEME_PRESETS, type ThemePresetId } from '../../../public/themeUtils'
import { ELEMENT_REGISTRY } from '../registry/elements'
import {
  DEFAULT_DESIGN_CONFIG,
  type BuilderDevice,
  type BuilderTab,
  type ElementId,
  type ElementStyleProps,
  type FooterColumnKey,
  type SectionOrderKey,
  type WebsiteDesignConfig,
} from '../types/builder'
import { normalizeDesignConfig } from '../utils/designConfig'
import type { BuilderBrandState } from '../services/builderApi'

export interface BuilderSnapshot {
  brand: BuilderBrandState
  designConfig: WebsiteDesignConfig
  label: string
}

const MAX_HISTORY = 50

function cloneDesignConfig(cfg: WebsiteDesignConfig): WebsiteDesignConfig {
  return normalizeDesignConfig(JSON.parse(JSON.stringify(cfg)))
}

function cloneSnapshot(brand: BuilderBrandState, designConfig: WebsiteDesignConfig, label: string): BuilderSnapshot {
  return {
    brand: { ...brand },
    designConfig: cloneDesignConfig(designConfig),
    label,
  }
}

export function useBuilderStore(initialBrand: BuilderBrandState, initialDesign: WebsiteDesignConfig) {
  const [brand, setBrand] = useState<BuilderBrandState>(initialBrand)
  const [designConfig, setDesignConfig] = useState<WebsiteDesignConfig>(() => cloneDesignConfig(initialDesign))
  const [savedSnapshot, setSavedSnapshot] = useState<BuilderSnapshot>(() =>
    cloneSnapshot(initialBrand, initialDesign, 'Đã lưu'),
  )
  const [history, setHistory] = useState<BuilderSnapshot[]>(() => [
    cloneSnapshot(initialBrand, initialDesign, 'Khởi tạo'),
  ])
  const [historyIndex, setHistoryIndex] = useState(0)

  const [activeTab, setActiveTab] = useState<BuilderTab>('brand')
  const [activeDevice, setActiveDevice] = useState<BuilderDevice>('desktop')
  const [selectedElementId, setSelectedElementId] = useState<ElementId | null>('header')
  const [hoveredElementId, setHoveredElementId] = useState<ElementId | null>(null)
  const [zoom, setZoom] = useState<number | 'fit'>('fit')
  const [previewOnly, setPreviewOnly] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  const pushHistory = useCallback(
    (nextBrand: BuilderBrandState, nextDesign: WebsiteDesignConfig, label: string) => {
      const snap = cloneSnapshot(nextBrand, nextDesign, label)
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1)
        const next = [...sliced, snap].slice(-MAX_HISTORY)
        setHistoryIndex(next.length - 1)
        return next
      })
      setBrand(snap.brand)
      setDesignConfig(snap.designConfig)
    },
    [historyIndex],
  )

  const initFromSite = useCallback((nextBrand: BuilderBrandState, nextDesign: WebsiteDesignConfig) => {
    const snap = cloneSnapshot(nextBrand, nextDesign, 'Tải cấu hình')
    setBrand(snap.brand)
    setDesignConfig(snap.designConfig)
    setSavedSnapshot(snap)
    setHistory([snap])
    setHistoryIndex(0)
  }, [])

  const updateBrand = useCallback(
    (patch: Partial<BuilderBrandState>, label = 'Cập nhật thương hiệu') => {
      const nextBrand = { ...brand, ...patch }
      pushHistory(nextBrand, designConfig, label)
    },
    [brand, designConfig, pushHistory],
  )

  const applyPreset = useCallback(
    (presetId: ThemePresetId) => {
      const preset = THEME_PRESETS[presetId] || THEME_PRESETS.default
      const nextBrand: BuilderBrandState = {
        ...brand,
        themePreset: presetId,
        primaryColor: preset.primary,
        secondaryColor: preset.secondary,
        accentColor: preset.accent,
        pageBackground: preset.pageBackground,
        footerBackground: preset.footerBackground,
      }
      pushHistory(nextBrand, designConfig, `Áp dụng theme ${preset.label}`)
    },
    [brand, designConfig, pushHistory],
  )

  const updateElementStyle = useCallback(
    (elementId: ElementId, patch: Partial<ElementStyleProps>, device: BuilderDevice = activeDevice) => {
      const nextDesign = cloneDesignConfig(designConfig)
      const targetMap =
        device === 'desktop'
          ? nextDesign.layout.elements
          : (nextDesign.layout.responsive[device] = nextDesign.layout.responsive[device] || {})
      const merged: Record<string, unknown> = {
        ...(targetMap[elementId] || {}),
      }
      for (const [key, val] of Object.entries(patch)) {
        if (val === undefined || val === null || val === '') {
          delete merged[key]
        } else {
          merged[key] = val
        }
      }
      if (Object.keys(merged).length === 0) {
        delete targetMap[elementId]
      } else {
        targetMap[elementId] = merged as ElementStyleProps
      }
      const elLabel = ELEMENT_REGISTRY[elementId]?.label || elementId
      pushHistory(brand, nextDesign, `Sửa ${elLabel} (${device})`)
    },
    [activeDevice, brand, designConfig, pushHistory],
  )

  const resetElement = useCallback(
    (elementId: ElementId, device: BuilderDevice | 'all' = 'all') => {
      const nextDesign = cloneDesignConfig(designConfig)
      if (device === 'all' || device === 'desktop') {
        delete nextDesign.layout.elements[elementId]
      }
      if (device === 'all' || device === 'tablet') {
        delete nextDesign.layout.responsive.tablet?.[elementId]
      }
      if (device === 'all' || device === 'mobile') {
        delete nextDesign.layout.responsive.mobile?.[elementId]
      }
      const elLabel = ELEMENT_REGISTRY[elementId]?.label || elementId
      pushHistory(brand, nextDesign, `Đặt lại ${elLabel}`)
    },
    [brand, designConfig, pushHistory],
  )

  const resetSection = useCallback(
    (rootId: ElementId) => {
      const nextDesign = cloneDesignConfig(designConfig)
      const toReset = new Set<ElementId>([rootId])
      const collect = (id: ElementId) => {
        for (const el of Object.values(ELEMENT_REGISTRY)) {
          if (el.parentId === id) {
            toReset.add(el.id)
            collect(el.id)
          }
        }
      }
      collect(rootId)
      for (const id of toReset) {
        delete nextDesign.layout.elements[id]
        delete nextDesign.layout.responsive.tablet?.[id]
        delete nextDesign.layout.responsive.mobile?.[id]
      }
      pushHistory(brand, nextDesign, `Đặt lại khu vực ${ELEMENT_REGISTRY[rootId]?.label || rootId}`)
    },
    [brand, designConfig, pushHistory],
  )

  const resetAllDesign = useCallback(() => {
    const clean = cloneDesignConfig(DEFAULT_DESIGN_CONFIG)
    pushHistory(brand, clean, 'Đặt lại toàn bộ bố cục về mặc định')
  }, [brand, pushHistory])

  const setHeaderAlignment = useCallback(
    (headerAlignment: 'spread' | 'center' | 'left') => {
      const nextDesign = cloneDesignConfig(designConfig)
      nextDesign.layout.headerAlignment = headerAlignment
      pushHistory(brand, nextDesign, 'Đổi căn lề Header')
    },
    [brand, designConfig, pushHistory],
  )

  const reorderSections = useCallback(
    (sectionOrder: SectionOrderKey[]) => {
      const nextDesign = cloneDesignConfig(designConfig)
      nextDesign.layout.sectionOrder = sectionOrder
      pushHistory(brand, nextDesign, 'Sắp xếp thứ tự khu vực')
    },
    [brand, designConfig, pushHistory],
  )

  const reorderFooterColumns = useCallback(
    (footerColumnOrder: FooterColumnKey[]) => {
      const nextDesign = cloneDesignConfig(designConfig)
      nextDesign.layout.footerColumnOrder = footerColumnOrder
      pushHistory(brand, nextDesign, 'Sắp xếp cột Footer')
    },
    [brand, designConfig, pushHistory],
  )

  const updateCustomText = useCallback(
    (patch: NonNullable<WebsiteDesignConfig['layout']['customText']>) => {
      const nextDesign = cloneDesignConfig(designConfig)
      nextDesign.layout.customText = {
        ...(nextDesign.layout.customText || {}),
        ...patch,
      }
      pushHistory(brand, nextDesign, 'Cập nhật nội dung chữ')
    },
    [brand, designConfig, pushHistory],
  )

  const undo = useCallback(() => {
    if (historyIndex <= 0) return
    const nextIdx = historyIndex - 1
    const snap = history[nextIdx]
    setHistoryIndex(nextIdx)
    setBrand({ ...snap.brand })
    setDesignConfig(cloneDesignConfig(snap.designConfig))
  }, [history, historyIndex])

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return
    const nextIdx = historyIndex + 1
    const snap = history[nextIdx]
    setHistoryIndex(nextIdx)
    setBrand({ ...snap.brand })
    setDesignConfig(cloneDesignConfig(snap.designConfig))
  }, [history, historyIndex])

  const discard = useCallback(() => {
    const snap = cloneSnapshot(savedSnapshot.brand, savedSnapshot.designConfig, 'Khôi phục bản đã lưu')
    setBrand(snap.brand)
    setDesignConfig(snap.designConfig)
    setHistory([snap])
    setHistoryIndex(0)
  }, [savedSnapshot])

  const markSaved = useCallback(() => {
    setSavedSnapshot(cloneSnapshot(brand, designConfig, 'Đã lưu'))
  }, [brand, designConfig])

  const isDirty = useMemo(() => {
    return (
      JSON.stringify(brand) !== JSON.stringify(savedSnapshot.brand) ||
      JSON.stringify(designConfig) !== JSON.stringify(savedSnapshot.designConfig)
    )
  }, [brand, designConfig, savedSnapshot])

  return {
    brand,
    designConfig,
    activeTab,
    setActiveTab,
    activeDevice,
    setActiveDevice,
    selectedElementId,
    setSelectedElementId,
    hoveredElementId,
    setHoveredElementId,
    zoom,
    setZoom,
    previewOnly,
    setPreviewOnly,
    fullscreen,
    setFullscreen,
    canUndo: historyIndex > 0,
    canRedo: historyIndex < history.length - 1,
    isDirty,
    history,
    historyIndex,
    initFromSite,
    updateBrand,
    applyPreset,
    updateElementStyle,
    resetElement,
    resetSection,
    resetAllDesign,
    setHeaderAlignment,
    reorderSections,
    reorderFooterColumns,
    updateCustomText,
    undo,
    redo,
    discard,
    markSaved,
  }
}
