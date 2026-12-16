import { RotateCcw, Sliders } from 'lucide-react'
import { ELEMENT_REGISTRY } from '../registry/elements'
import type {
  BuilderDevice,
  ElementId,
  ElementStyleProps,
  SupportedFontFamily,
  WebsiteDesignConfig,
} from '../types/builder'
import { hasElementOverrides, resolveElementProps } from '../utils/designConfig'

interface PropertyInspectorProps {
  designConfig: WebsiteDesignConfig
  activeDevice: BuilderDevice
  selectedElementId: ElementId | null
  onUpdateElement: (id: ElementId, patch: Partial<ElementStyleProps>, device: BuilderDevice) => void
  onResetElement: (id: ElementId, device: BuilderDevice | 'all') => void
  onResetSection: (id: ElementId) => void
  onChangeHeaderAlignment: (align: 'spread' | 'center' | 'left') => void
  onUpdateCustomText: (patch: NonNullable<WebsiteDesignConfig['layout']['customText']>) => void
}

const FONT_OPTIONS: { label: string; value: SupportedFontFamily }[] = [
  { label: 'Mặc định hệ thống', value: '' },
  { label: 'Inter', value: 'Inter, system-ui, sans-serif' },
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans", system-ui, sans-serif' },
  { label: 'Be Vietnam Pro', value: '"Be Vietnam Pro", system-ui, sans-serif' },
  { label: 'Montserrat', value: 'Montserrat, system-ui, sans-serif' },
  { label: 'Georgia (Serif)', value: 'Georgia, serif' },
]

export default function PropertyInspector({
  designConfig,
  activeDevice,
  selectedElementId,
  onUpdateElement,
  onResetElement,
  onResetSection,
  onChangeHeaderAlignment,
  onUpdateCustomText,
}: PropertyInspectorProps) {
  if (!selectedElementId || !ELEMENT_REGISTRY[selectedElementId]) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-white p-6 text-center text-xs text-slate-500">
        <Sliders size={24} className="mb-2 text-slate-300" />
        <p className="font-semibold text-slate-700">Chưa chọn thành phần</p>
        <p className="mt-1">Nhấp vào bất kỳ thành phần nào trên web hoặc cây cấu trúc để chỉnh sửa thuộc tính.</p>
      </div>
    )
  }

  const meta = ELEMENT_REGISTRY[selectedElementId]
  const resolved = resolveElementProps(designConfig, selectedElementId, activeDevice)
  const hasDeviceOverride =
    activeDevice === 'desktop'
      ? Boolean(designConfig.layout.elements[selectedElementId])
      : Boolean(designConfig.layout.responsive[activeDevice]?.[selectedElementId])
  const hasAnyOverride = hasElementOverrides(designConfig, selectedElementId)

  const update = (patch: Partial<ElementStyleProps>) => {
    onUpdateElement(selectedElementId, patch, activeDevice)
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white">
      <div className="border-b border-slate-200 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-slate-900">{meta.label}</div>
            <div className="text-[11px] text-slate-500">
              Đang chỉnh:{' '}
              <span className="font-semibold text-blue-700">
                {activeDevice === 'desktop' ? 'Desktop (Gốc)' : activeDevice === 'tablet' ? 'Tablet' : 'Mobile'}
              </span>
            </div>
          </div>
          {hasAnyOverride && (
            <button
              type="button"
              onClick={() => onResetElement(selectedElementId, activeDevice)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-rose-600"
              title="Đặt lại thuộc tính thành phần này"
            >
              <RotateCcw size={11} />
              <span>{hasDeviceOverride ? 'Reset' : 'Mặc định'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
        {/* Header specific alignment */}
        {selectedElementId === 'header' && (
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <label className="block font-semibold text-slate-700">Căn lề Header Desktop</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'spread', label: 'Trải đều' },
                  { id: 'center', label: 'Giữa' },
                  { id: 'left', label: 'Trái' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeHeaderAlignment(opt.id)}
                  className={`rounded-lg border py-1.5 text-[11px] font-semibold ${
                    designConfig.layout.headerAlignment === opt.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Custom static text if supported */}
        {meta.staticTextKey && (
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <label className="block font-semibold text-slate-700">Nội dung tiêu đề / nhãn</label>
            <input
              type="text"
              value={designConfig.layout.customText?.[meta.staticTextKey] || ''}
              onChange={(e) => onUpdateCustomText({ [meta.staticTextKey!]: e.target.value })}
              placeholder="Để trống để dùng chữ mặc định"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        )}

        {/* Typography (Text & Button & Container) */}
        {(meta.category === 'text' || meta.category === 'button' || meta.category === 'container') && (
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Kiểu chữ & Màu chữ</div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Font chữ</label>
              <select
                value={resolved.fontFamily || ''}
                onChange={(e) => update({ fontFamily: e.target.value as SupportedFontFamily })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.label} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Cỡ chữ (px)</label>
                <input
                  type="text"
                  value={resolved.fontSize || ''}
                  onChange={(e) => update({ fontSize: e.target.value })}
                  placeholder="vd: 16px"
                  className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Độ đậm</label>
                <select
                  value={resolved.fontWeight || ''}
                  onChange={(e) => update({ fontWeight: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Mặc định</option>
                  <option value="400">Thường (400)</option>
                  <option value="600">Vừa (600)</option>
                  <option value="700">Đậm (700)</option>
                  <option value="800">Rất đậm (800)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Màu chữ</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={resolved.color || '#14243e'}
                    onChange={(e) => update({ color: e.target.value })}
                    className="h-7 w-7 cursor-pointer rounded border border-slate-200"
                  />
                  <input
                    type="text"
                    value={resolved.color || ''}
                    onChange={(e) => update({ color: e.target.value })}
                    placeholder="Mặc định"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Căn lề</label>
                <select
                  value={resolved.textAlign || ''}
                  onChange={(e) => update({ textAlign: (e.target.value || undefined) as ElementStyleProps['textAlign'] })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Mặc định</option>
                  <option value="left">Trái</option>
                  <option value="center">Giữa</option>
                  <option value="right">Phải</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Surface & Borders */}
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Nền, Viền & Bo góc</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Màu nền</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={resolved.backgroundColor || '#ffffff'}
                  onChange={(e) => update({ backgroundColor: e.target.value })}
                  className="h-7 w-7 cursor-pointer rounded border border-slate-200"
                />
                <input
                  type="text"
                  value={resolved.backgroundColor || ''}
                  onChange={(e) => update({ backgroundColor: e.target.value })}
                  placeholder="Mặc định"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Màu viền</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={resolved.borderColor || '#e2e8f0'}
                  onChange={(e) => update({ borderColor: e.target.value })}
                  className="h-7 w-7 cursor-pointer rounded border border-slate-200"
                />
                <input
                  type="text"
                  value={resolved.borderColor || ''}
                  onChange={(e) => update({ borderColor: e.target.value })}
                  placeholder="Mặc định"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Bo góc (px)</label>
              <input
                type="text"
                value={resolved.borderRadius || ''}
                onChange={(e) => update({ borderRadius: e.target.value })}
                placeholder="vd: 12px"
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Độ dày viền</label>
              <input
                type="text"
                value={resolved.borderWidth || ''}
                onChange={(e) => update({ borderWidth: e.target.value })}
                placeholder="vd: 1px"
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              Độ mờ (Opacity): {resolved.opacity ?? 100}%
            </label>
            <input
              type="range"
              min={10}
              max={100}
              value={resolved.opacity ?? 100}
              onChange={(e) => update({ opacity: Number(e.target.value) })}
              className="w-full accent-blue-600"
            />
          </div>
        </div>

        {/* Spacing */}
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Khoảng cách & Kích thước</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Padding</label>
              <input
                type="text"
                value={resolved.padding || ''}
                onChange={(e) => update({ padding: e.target.value })}
                placeholder="vd: 12px 16px"
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Margin</label>
              <input
                type="text"
                value={resolved.margin || ''}
                onChange={(e) => update({ margin: e.target.value })}
                placeholder="vd: 0px 0px 16px"
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              />
            </div>
          </div>
          {meta.category === 'image' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Hiển thị ảnh</label>
              <select
                value={resolved.objectFit || ''}
                onChange={(e) => update({ objectFit: (e.target.value || undefined) as ElementStyleProps['objectFit'] })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              >
                <option value="">Mặc định</option>
                <option value="cover">Phủ kín (Cover)</option>
                <option value="contain">Giữ nguyên tỉ lệ (Contain)</option>
              </select>
            </div>
          )}
        </div>

        {/* Reset section */}
        {(meta.category === 'container' || selectedElementId === 'header' || selectedElementId === 'footer') && (
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => onResetSection(selectedElementId)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <RotateCcw size={13} />
              <span>Đặt lại toàn bộ khu vực {meta.label}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
