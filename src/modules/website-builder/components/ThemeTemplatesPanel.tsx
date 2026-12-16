import { Check, Sparkles } from 'lucide-react'
import { THEME_PRESETS, type ThemePresetId } from '../../../public/themeUtils'

interface ThemeTemplatesPanelProps {
  currentPreset: ThemePresetId
  onApplyPreset: (id: ThemePresetId) => void
}

export default function ThemeTemplatesPanel({ currentPreset, onApplyPreset }: ThemeTemplatesPanelProps) {
  const presets = Object.entries(THEME_PRESETS) as [ThemePresetId, (typeof THEME_PRESETS)[ThemePresetId]][]

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
          <Sparkles size={14} className="text-violet-600" />
          <span>Mẫu giao diện có sẵn</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Chọn nhanh bộ màu & phong cách tổng thể, sau đó bạn có thể tinh chỉnh từng thành phần trong Trình sửa bố cục.
        </p>

        <div className="mt-3 space-y-2.5">
          {presets.map(([id, p]) => {
            const active = currentPreset === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => onApplyPreset(id)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-500'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{p.label}</span>
                    {active && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <Check size={10} /> Đang dùng
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{p.subtitle}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="h-5 w-5 rounded-full border border-slate-200" style={{ backgroundColor: p.primary }} />
                  <span className="h-5 w-5 rounded-full border border-slate-200" style={{ backgroundColor: p.secondary }} />
                  <span className="h-5 w-5 rounded-full border border-slate-200" style={{ backgroundColor: p.accent }} />
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
