import { CheckCircle2, ExternalLink, Globe2, Paintbrush, Sparkles } from 'lucide-react'
import type { BuilderSiteSummary } from '../services/builderApi'

interface WebsiteOverviewProps {
  sites: BuilderSiteSummary[]
  selectedSiteId: string
  onSelectSite: (id: string) => void
  onOpenEditor: (tab: 'brand' | 'layout') => void
}

export default function WebsiteOverview({
  sites,
  selectedSiteId,
  onSelectSite,
  onOpenEditor,
}: WebsiteOverviewProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-900">Chọn website để thiết kế</h2>
        <p className="mt-1 text-xs text-slate-500">
          Mỗi website dùng chung hệ thống dữ liệu xe nhưng có giao diện, màu sắc, ảnh nền và bố cục hoàn toàn độc lập.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sites.map((site) => {
            const active = site.id === selectedSiteId
            const primaryColor = (site.raw.branding?.primaryColor as string) || '#14243e'
            const preset = (site.raw.branding?.themePreset as string) || 'default'
            return (
              <div
                key={site.id}
                onClick={() => onSelectSite(site.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition-all ${
                  active
                    ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-500'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <Globe2 size={16} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-900">{site.name}</span>
                        {site.isPrimaryVtAuto && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                            Gốc
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {site.origin || site.brand_key}
                      </div>
                    </div>
                  </div>
                  {active && <CheckCircle2 size={16} className="shrink-0 text-blue-600" />}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                    Theme: {preset}
                  </span>
                  {site.origin && (
                    <a
                      href={site.origin}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                    >
                      <span>Mở web</span>
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onOpenEditor('brand')}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-blue-700"
        >
          <Paintbrush size={14} />
          <span>Chỉnh màu sắc & thương hiệu</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenEditor('layout')}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
        >
          <Sparkles size={14} className="text-violet-600" />
          <span>Mở trình chỉnh sửa bố cục trực quan</span>
        </button>
      </div>
    </div>
  )
}
