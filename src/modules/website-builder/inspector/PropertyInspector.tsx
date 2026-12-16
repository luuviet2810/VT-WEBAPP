import { RotateCcw, Sliders, X } from 'lucide-react'
import { ELEMENT_REGISTRY } from '../registry/elements'
import type { BuilderBrandState } from '../services/builderApi'
import type {
  BuilderDevice,
  ElementId,
  ElementStyleProps,
  SupportedFontFamily,
  WebsiteDesignConfig,
} from '../types/builder'
import { getElementPropertySource, hasElementOverrides, resolveElementProps } from '../utils/designConfig'

interface PropertyInspectorProps {
  designConfig: WebsiteDesignConfig
  brand?: Pick<BuilderBrandState, 'primaryColor' | 'secondaryColor' | 'accentColor' | 'pageBackground' | 'footerBackground'>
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

interface ControlCapabilities {
  typography: boolean
  textAlign: boolean
  background: boolean
  border: boolean
  borderRadius: boolean
  opacity: boolean
  padding: boolean
  margin: boolean
  gap: boolean
  logoSize: boolean
  objectFit: boolean
}

const ALL_CONTAINER_CONTROLS: ControlCapabilities = {
  typography: true,
  textAlign: true,
  background: true,
  border: true,
  borderRadius: true,
  opacity: true,
  padding: true,
  margin: true,
  gap: true,
  logoSize: false,
  objectFit: false,
}

const CONTROLS_BY_ELEMENT: Record<ElementId, ControlCapabilities> = {
  page: {
    typography: true,
    textAlign: false,
    background: true,
    border: false,
    borderRadius: false,
    opacity: false,
    padding: true,
    margin: false,
    gap: false,
    logoSize: false,
    objectFit: false,
  },
  header: { ...ALL_CONTAINER_CONTROLS, margin: false },
  logo: {
    typography: false,
    textAlign: false,
    background: false,
    border: false,
    borderRadius: true,
    opacity: true,
    padding: false,
    margin: true,
    gap: false,
    logoSize: true,
    objectFit: true,
  },
  navigation: {
    typography: true,
    textAlign: false,
    background: false,
    border: false,
    borderRadius: false,
    opacity: true,
    padding: true,
    margin: false,
    gap: true,
    logoSize: false,
    objectFit: false,
  },
  'search-bar': {
    typography: true,
    textAlign: false,
    background: true,
    border: true,
    borderRadius: true,
    opacity: true,
    padding: false,
    margin: true,
    gap: false,
    logoSize: false,
    objectFit: false,
  },
  'filter-section': {
    typography: true,
    textAlign: false,
    background: true,
    border: true,
    borderRadius: true,
    opacity: true,
    padding: true,
    margin: true,
    gap: true,
    logoSize: false,
    objectFit: false,
  },
  'vehicle-listing': ALL_CONTAINER_CONTROLS,
  'vehicle-card': ALL_CONTAINER_CONTROLS,
  'vehicle-image': {
    typography: false,
    textAlign: false,
    background: false,
    border: false,
    borderRadius: true,
    opacity: true,
    padding: false,
    margin: false,
    gap: false,
    logoSize: false,
    objectFit: true,
  },
  'vehicle-name': {
    typography: true,
    textAlign: true,
    background: false,
    border: false,
    borderRadius: false,
    opacity: true,
    padding: false,
    margin: true,
    gap: false,
    logoSize: false,
    objectFit: false,
  },
  'vehicle-specs': {
    typography: true,
    textAlign: true,
    background: false,
    border: false,
    borderRadius: false,
    opacity: true,
    padding: false,
    margin: true,
    gap: false,
    logoSize: false,
    objectFit: false,
  },
  'vehicle-price': {
    typography: true,
    textAlign: true,
    background: false,
    border: false,
    borderRadius: false,
    opacity: true,
    padding: false,
    margin: true,
    gap: false,
    logoSize: false,
    objectFit: false,
  },
  'request-button': {
    typography: true,
    textAlign: false,
    background: true,
    border: true,
    borderRadius: true,
    opacity: true,
    padding: true,
    margin: true,
    gap: false,
    logoSize: false,
    objectFit: false,
  },
  'contact-button': {
    typography: true,
    textAlign: false,
    background: true,
    border: true,
    borderRadius: true,
    opacity: true,
    padding: true,
    margin: true,
    gap: false,
    logoSize: false,
    objectFit: false,
  },
  footer: ALL_CONTAINER_CONTROLS,
  'footer-contact': ALL_CONTAINER_CONTROLS,
  'footer-addresses': ALL_CONTAINER_CONTROLS,
  'footer-social': ALL_CONTAINER_CONTROLS,
  'footer-copyright': {
    typography: true,
    textAlign: true,
    background: false,
    border: false,
    borderRadius: false,
    opacity: true,
    padding: true,
    margin: true,
    gap: false,
    logoSize: false,
    objectFit: false,
  },
}

function parsePx(val?: string): number | null {
  if (!val) return null
  const m = val.trim().match(/^(-?\d+(?:\.\d+)?)\s*px$/i)
  return m ? Math.round(Number(m[1])) : null
}

function PropLabel({
  label,
  source,
  onReset,
}: {
  label: string
  source: 'custom' | 'inherited' | 'default'
  onReset?: () => void
}) {
  return (
    <div className="mb-1 flex items-center justify-between gap-1">
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-600">{label}</span>
        {source === 'custom' && (
          <span className="rounded bg-blue-100 px-1 py-0.2 text-[9px] font-bold text-blue-700">Tùy chỉnh</span>
        )}
        {source === 'inherited' && (
          <span className="rounded bg-slate-100 px-1 py-0.2 text-[9px] font-medium text-slate-500">Kế thừa</span>
        )}
      </div>
      {source === 'custom' && onReset && (
        <button
          type="button"
          onClick={onReset}
          title={`Đặt lại ${label}`}
          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
        >
          <X size={11} />
        </button>
      )}
    </div>
  )
}

function PxSliderField({
  label,
  value,
  min,
  max,
  step = 1,
  placeholder,
  source,
  onChange,
  onReset,
}: {
  label: string
  value?: string
  min: number
  max: number
  step?: number
  placeholder: string
  source: 'custom' | 'inherited' | 'default'
  onChange: (val: string) => void
  onReset: () => void
}) {
  const num = parsePx(value)
  return (
    <div>
      <PropLabel label={label} source={source} onReset={onReset} />
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={num ?? min}
          onChange={(e) => onChange(`${e.target.value}px`)}
          className="min-w-0 flex-1 accent-blue-600"
        />
        <div className="flex items-center rounded-lg border border-slate-200 bg-white px-1.5 py-1">
          <input
            type="number"
            min={min}
            max={max * 2}
            value={num ?? ''}
            placeholder={placeholder}
            onChange={(e) => {
              const raw = e.target.value.trim()
              onChange(raw === '' ? '' : `${raw}px`)
            }}
            className="w-10 bg-transparent text-right text-[11px] font-semibold text-slate-800 focus:outline-none"
          />
          <span className="ml-0.5 text-[10px] text-slate-400">px</span>
        </div>
      </div>
    </div>
  )
}

function ColorSwatchField({
  label,
  value,
  fallbackHex,
  swatches,
  source,
  onChange,
  onReset,
}: {
  label: string
  value?: string
  fallbackHex: string
  swatches: { label: string; color: string }[]
  source: 'custom' | 'inherited' | 'default'
  onChange: (val: string) => void
  onReset: () => void
}) {
  return (
    <div>
      <PropLabel label={label} source={source} onReset={onReset} />
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallbackHex}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-7 shrink-0 cursor-pointer rounded border border-slate-200"
        />
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Mặc định"
          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-mono"
        />
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        {swatches.map((s) => (
          <button
            key={`${s.label}-${s.color}`}
            type="button"
            title={`${s.label} (${s.color})`}
            onClick={() => onChange(s.color)}
            className={`h-4 w-4 rounded-full border transition-transform hover:scale-110 ${
              value?.toLowerCase() === s.color.toLowerCase() ? 'ring-2 ring-blue-600 ring-offset-1' : 'border-slate-300'
            }`}
            style={{ backgroundColor: s.color }}
          />
        ))}
      </div>
    </div>
  )
}

export default function PropertyInspector({
  designConfig,
  brand,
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
        <p className="mt-1">Nhấp trực tiếp vào bất kỳ thành phần nào trên bản xem trước để chỉnh sửa.</p>
      </div>
    )
  }

  const meta = ELEMENT_REGISTRY[selectedElementId]
  const caps = CONTROLS_BY_ELEMENT[selectedElementId] || ALL_CONTAINER_CONTROLS
  const resolved = resolveElementProps(designConfig, selectedElementId, activeDevice)
  const hasDeviceOverride =
    activeDevice === 'desktop'
      ? Boolean(designConfig.layout.elements[selectedElementId])
      : Boolean(designConfig.layout.responsive[activeDevice]?.[selectedElementId])
  const hasAnyOverride = hasElementOverrides(designConfig, selectedElementId)

  const update = (patch: Partial<ElementStyleProps>) => {
    onUpdateElement(selectedElementId, patch, activeDevice)
  }
  const src = (prop: keyof ElementStyleProps) =>
    getElementPropertySource(designConfig, selectedElementId, prop, activeDevice)

  const swatches: { label: string; color: string }[] = [
    ...(brand?.primaryColor ? [{ label: 'Màu chính', color: brand.primaryColor }] : []),
    ...(brand?.secondaryColor ? [{ label: 'Màu phụ', color: brand.secondaryColor }] : []),
    ...(brand?.accentColor ? [{ label: 'Điểm nhấn', color: brand.accentColor }] : []),
    { label: 'Trắng', color: '#ffffff' },
    { label: 'Xám nhạt', color: '#f1f5f9' },
    { label: 'Tối', color: '#0f172a' },
  ]

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white">
      <div className="border-b border-slate-200 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-slate-900">{meta.label}</div>
            <div className="text-[11px] text-slate-500">
              Thiết bị:{' '}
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
              title="Đặt lại toàn bộ thuộc tính thành phần này"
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
            <label className="block font-semibold text-slate-700">Bố cục Header Desktop</label>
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
            <label className="block font-semibold text-slate-700">{meta.staticTextLabel || 'Nội dung tiêu đề'}</label>
            <input
              type="text"
              value={designConfig.layout.customText?.[meta.staticTextKey] || ''}
              onChange={(e) => onUpdateCustomText({ [meta.staticTextKey!]: e.target.value })}
              placeholder="Để trống để dùng chữ mặc định"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        )}

        {/* Logo size */}
        {caps.logoSize && (
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Kích thước Logo</div>
            <PxSliderField
              label="Chiều cao"
              value={resolved.height}
              min={24}
              max={120}
              placeholder="48"
              source={src('height')}
              onChange={(val) => update({ height: val })}
              onReset={() => update({ height: undefined })}
            />
          </div>
        )}

        {/* Typography */}
        {caps.typography && (
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Kiểu chữ & Màu chữ</div>
            <div>
              <PropLabel label="Font chữ" source={src('fontFamily')} onReset={() => update({ fontFamily: undefined })} />
              <select
                value={resolved.fontFamily || ''}
                onChange={(e) => update({ fontFamily: (e.target.value || undefined) as SupportedFontFamily })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.label} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <PxSliderField
              label="Cỡ chữ"
              value={resolved.fontSize}
              min={11}
              max={42}
              placeholder="15"
              source={src('fontSize')}
              onChange={(val) => update({ fontSize: val })}
              onReset={() => update({ fontSize: undefined })}
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <PropLabel label="Độ đậm" source={src('fontWeight')} onReset={() => update({ fontWeight: undefined })} />
                <select
                  value={resolved.fontWeight || ''}
                  onChange={(e) => update({ fontWeight: e.target.value || undefined })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Mặc định</option>
                  <option value="400">Thường (400)</option>
                  <option value="600">Vừa (600)</option>
                  <option value="700">Đậm (700)</option>
                  <option value="800">Rất đậm (800)</option>
                </select>
              </div>
              {caps.textAlign && (
                <div>
                  <PropLabel label="Căn lề" source={src('textAlign')} onReset={() => update({ textAlign: undefined })} />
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
              )}
            </div>

            <ColorSwatchField
              label="Màu chữ"
              value={resolved.color}
              fallbackHex="#14243e"
              swatches={swatches}
              source={src('color')}
              onChange={(val) => update({ color: val })}
              onReset={() => update({ color: undefined })}
            />
          </div>
        )}

        {/* Surface & Borders */}
        {(caps.background || caps.border || caps.borderRadius || caps.opacity) && (
          <div className="space-y-3 border-t border-slate-100 pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Nền, Viền & Bo góc</div>

            {caps.background && (
              <ColorSwatchField
                label="Màu nền"
                value={resolved.backgroundColor}
                fallbackHex="#ffffff"
                swatches={swatches}
                source={src('backgroundColor')}
                onChange={(val) => update({ backgroundColor: val })}
                onReset={() => update({ backgroundColor: undefined })}
              />
            )}

            {caps.border && (
              <>
                <ColorSwatchField
                  label="Màu viền"
                  value={resolved.borderColor}
                  fallbackHex="#e2e8f0"
                  swatches={swatches}
                  source={src('borderColor')}
                  onChange={(val) => update({ borderColor: val })}
                  onReset={() => update({ borderColor: undefined })}
                />
                <PxSliderField
                  label="Độ dày viền"
                  value={resolved.borderWidth}
                  min={0}
                  max={8}
                  placeholder="1"
                  source={src('borderWidth')}
                  onChange={(val) => update({ borderWidth: val })}
                  onReset={() => update({ borderWidth: undefined })}
                />
              </>
            )}

            {caps.borderRadius && (
              <PxSliderField
                label="Bo góc"
                value={resolved.borderRadius}
                min={0}
                max={36}
                placeholder="12"
                source={src('borderRadius')}
                onChange={(val) => update({ borderRadius: val })}
                onReset={() => update({ borderRadius: undefined })}
              />
            )}

            {caps.opacity && (
              <div>
                <PropLabel
                  label={`Độ mờ (Opacity): ${resolved.opacity ?? 100}%`}
                  source={src('opacity')}
                  onReset={() => update({ opacity: undefined })}
                />
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={resolved.opacity ?? 100}
                  onChange={(e) => update({ opacity: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </div>
            )}
          </div>
        )}

        {/* Spacing & Image Fit */}
        {(caps.padding || caps.margin || caps.gap || caps.objectFit) && (
          <div className="space-y-2.5 border-t border-slate-100 pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Khoảng cách & Hiển thị</div>
            {caps.padding && (
              <PxSliderField
                label="Khoảng đệm trong (Padding)"
                value={resolved.padding}
                min={0}
                max={48}
                step={2}
                placeholder="16"
                source={src('padding')}
                onChange={(val) => update({ padding: val })}
                onReset={() => update({ padding: undefined })}
              />
            )}
            {caps.margin && (
              <PxSliderField
                label="Khoảng cách ngoài (Margin)"
                value={resolved.margin}
                min={0}
                max={48}
                step={2}
                placeholder="0"
                source={src('margin')}
                onChange={(val) => update({ margin: val })}
                onReset={() => update({ margin: undefined })}
              />
            )}
            {caps.gap && (
              <PxSliderField
                label="Khoảng cách các mục (Gap)"
                value={resolved.gap}
                min={0}
                max={48}
                step={2}
                placeholder="12"
                source={src('gap')}
                onChange={(val) => update({ gap: val })}
                onReset={() => update({ gap: undefined })}
              />
            )}
            {caps.objectFit && (
              <div>
                <PropLabel
                  label="Cách lấp đầy ảnh"
                  source={src('objectFit')}
                  onReset={() => update({ objectFit: undefined })}
                />
                <select
                  value={resolved.objectFit || ''}
                  onChange={(e) => update({ objectFit: (e.target.value || undefined) as ElementStyleProps['objectFit'] })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Mặc định</option>
                  <option value="cover">Phủ kín khung (Cover)</option>
                  <option value="contain">Giữ nguyên tỉ lệ (Contain)</option>
                </select>
              </div>
            )}
          </div>
        )}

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
