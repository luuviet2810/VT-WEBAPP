import { useEffect, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  RotateCcw,
  Square,
  Type,
} from 'lucide-react'
import { ELEMENT_REGISTRY } from '../registry/elements'
import type {
  BuilderDevice,
  ElementId,
  FooterColumnKey,
  SectionOrderKey,
  WebsiteDesignConfig,
} from '../types/builder'
import { hasElementOverrides } from '../utils/designConfig'

interface LayerTreeProps {
  designConfig: WebsiteDesignConfig
  activeDevice: BuilderDevice
  selectedElementId: ElementId | null
  onSelectElement: (id: ElementId) => void
  onHoverElement: (id: ElementId | null) => void
  onToggleHidden: (id: ElementId, hidden: boolean) => void
  onResetElement: (id: ElementId) => void
  onReorderFooterColumns: (order: FooterColumnKey[]) => void
  onReorderSections: (order: SectionOrderKey[]) => void
}

function CategoryIcon({ category }: { category: string }) {
  if (category === 'text') return <Type size={13} className="text-sky-600" />
  if (category === 'button') return <MousePointerClick size={13} className="text-violet-600" />
  if (category === 'image') return <ImageIcon size={13} className="text-emerald-600" />
  return <Square size={13} className="text-slate-500" />
}

const FOOTER_COL_LABELS: Record<FooterColumnKey, { label: string; elementId: ElementId }> = {
  'brand-contact': { label: 'Cột 1: Thông tin & Liên hệ', elementId: 'footer-contact' },
  addresses: { label: 'Cột 2: Địa chỉ chi nhánh', elementId: 'footer-addresses' },
  social: { label: 'Cột 3: Mạng xã hội', elementId: 'footer-social' },
}

const SECTION_LABELS: Record<SectionOrderKey, string> = {
  'search-filter': 'Thanh tìm kiếm & Bộ lọc',
  'vehicle-listing': 'Danh sách xe',
}

export default function LayerTree({
  designConfig,
  activeDevice,
  selectedElementId,
  onSelectElement,
  onHoverElement,
  onToggleHidden,
  onResetElement,
  onReorderFooterColumns,
  onReorderSections,
}: LayerTreeProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [dragFooterCol, setDragFooterCol] = useState<FooterColumnKey | null>(null)

  useEffect(() => {
    if (!selectedElementId) return
    const ancestors: string[] = []
    let cur = ELEMENT_REGISTRY[selectedElementId]?.parentId
    while (cur) {
      ancestors.push(cur)
      cur = ELEMENT_REGISTRY[cur]?.parentId ?? null
    }
    if (ancestors.length > 0) {
      setCollapsed((prev) => {
        const next = { ...prev }
        let changed = false
        for (const a of ancestors) {
          if (next[a]) {
            next[a] = false
            changed = true
          }
        }
        return changed ? next : prev
      })
    }
  }, [selectedElementId])

  const renderNode = (id: ElementId, depth = 0) => {
    const meta = ELEMENT_REGISTRY[id]
    if (!meta) return null
    const children = Object.values(ELEMENT_REGISTRY).filter((e) => e.parentId === id)
    const isCollapsed = !!collapsed[id]
    const isSelected = selectedElementId === id
    const overridden = hasElementOverrides(designConfig, id)
    const isHidden = !!(
      designConfig.layout.responsive[activeDevice === 'desktop' ? 'tablet' : activeDevice]?.[id]?.hidden ??
      designConfig.layout.elements[id]?.hidden
    )

    return (
      <div key={id}>
        <div
          onMouseEnter={() => onHoverElement(id)}
          onMouseLeave={() => onHoverElement(null)}
          className={`group flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-colors ${
            isSelected
              ? 'bg-blue-50 font-semibold text-blue-700 ring-1 ring-blue-200'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
        >
          {children.length > 0 ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
              }}
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}

          <button
            type="button"
            onClick={() => onSelectElement(id)}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            <CategoryIcon category={meta.category} />
            <span className={`truncate ${isHidden ? 'line-through opacity-50' : ''}`}>{meta.label}</span>
            {overridden && (
              <span
                title="Đã tùy chỉnh"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600"
              />
            )}
          </button>

          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
            {meta.canHide && (
              <button
                type="button"
                title={isHidden ? 'Hiện thành phần' : 'Ẩn thành phần'}
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleHidden(id, !isHidden)
                }}
                className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                {isHidden ? <EyeOff size={12} /> : <Eye size={12} />}
              </button>
            )}
            {overridden && (
              <button
                type="button"
                title="Đặt lại mặc định"
                onClick={(e) => {
                  e.stopPropagation()
                  onResetElement(id)
                }}
                className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-rose-600"
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>
        </div>

        {children.length > 0 && !isCollapsed && (
          <div className="space-y-0.5">{children.map((c) => renderNode(c.id, depth + 1))}</div>
        )}
      </div>
    )
  }

  const moveFooterCol = (col: FooterColumnKey, dir: -1 | 1) => {
    const arr = [...designConfig.layout.footerColumnOrder]
    const idx = arr.indexOf(col)
    if (idx < 0) return
    const nextIdx = idx + dir
    if (nextIdx < 0 || nextIdx >= arr.length) return
    ;[arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]]
    onReorderFooterColumns(arr)
  }

  const moveSection = (sec: SectionOrderKey, dir: -1 | 1) => {
    const arr = [...designConfig.layout.sectionOrder]
    const idx = arr.indexOf(sec)
    if (idx < 0) return
    const nextIdx = idx + dir
    if (nextIdx < 0 || nextIdx >= arr.length) return
    ;[arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]]
    onReorderSections(arr)
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
          <Layers size={14} className="text-blue-600" />
          <span>Cấu trúc trang</span>
        </div>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
          19 vùng
        </span>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-2.5">
        <div className="space-y-0.5">{renderNode('page', 0)}</div>

        {/* Sắp xếp cột Footer (Kéo thả hoặc mũi tên) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Thứ tự cột Footer (Kéo thả)
          </div>
          <div className="space-y-1.5">
            {designConfig.layout.footerColumnOrder.map((col, idx) => {
              const info = FOOTER_COL_LABELS[col]
              return (
                <div
                  key={col}
                  draggable
                  onDragStart={() => setDragFooterCol(col)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!dragFooterCol || dragFooterCol === col) return
                    const arr = [...designConfig.layout.footerColumnOrder]
                    const from = arr.indexOf(dragFooterCol)
                    const to = arr.indexOf(col)
                    if (from >= 0 && to >= 0) {
                      arr.splice(from, 1)
                      arr.splice(to, 0, dragFooterCol)
                      onReorderFooterColumns(arr)
                    }
                    setDragFooterCol(null)
                  }}
                  onClick={() => onSelectElement(info.elementId)}
                  className="flex cursor-grab items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 shadow-2xs active:cursor-grabbing"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <GripVertical size={13} className="shrink-0 text-slate-400" />
                    <span className="truncate">{info.label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation()
                        moveFooterCol(col, -1)
                      }}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === designConfig.layout.footerColumnOrder.length - 1}
                      onClick={(e) => {
                        e.stopPropagation()
                        moveFooterCol(col, 1)
                      }}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                    >
                      <ArrowDown size={12} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Sắp xếp thứ tự khối chính */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Thứ tự khối nội dung
          </div>
          <div className="space-y-1.5">
            {designConfig.layout.sectionOrder.map((sec, idx) => (
              <div
                key={sec}
                className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 shadow-2xs"
              >
                <span className="truncate">{SECTION_LABELS[sec]}</span>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSection(sec, -1)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === designConfig.layout.sectionOrder.length - 1}
                    onClick={() => moveSection(sec, 1)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowDown size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
