import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2, Monitor, Palette, Save, Smartphone } from 'lucide-react'
import {
  BRAND_PALETTES,
  deriveThemeFromBranding,
  resolvePaletteId,
  type BrandPaletteDefinition,
  type BrandPaletteId,
} from '../public/themeUtils'
import { saveSiteBrandingFields, type ManagedSiteSummary } from '../services/siteManagement.service'
import type { WhiteLabelSite } from './WhiteLabelSitesEditor'

interface Props {
  mode: 'admin' | 'partner'
  site: WhiteLabelSite
  isPrimaryVtAuto?: boolean
  onSiteUpdated: (updated: WhiteLabelSite) => void
  onDirtyChange?: (dirty: boolean) => void
}

function getSitePaletteId(site: WhiteLabelSite): BrandPaletteId {
  const b = (site.branding || {}) as Record<string, unknown>
  const resolved = resolvePaletteId(b.themePreset)
  if (resolved === 'default' || resolved === 'neon-sport') {
    const primary = typeof b.primaryColor === 'string' ? b.primaryColor.trim().toUpperCase() : ''
    const matched = BRAND_PALETTES.find((p) => p.primary.toUpperCase() === primary)
    return matched ? matched.id : 'classic-navy'
  }
  return resolved
}

export default function SiteThemePalettePanel({
  mode,
  site,
  isPrimaryVtAuto = false,
  onSiteUpdated,
  onDirtyChange,
}: Props) {
  const savedPaletteId = useMemo(() => getSitePaletteId(site), [site])
  const [selectedId, setSelectedId] = useState<BrandPaletteId>(savedPaletteId)
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setSelectedId(savedPaletteId)
    setToast(null)
    setError(null)
  }, [site.id, savedPaletteId])

  const isDirty = selectedId !== savedPaletteId

  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])

  const selectedPalette: BrandPaletteDefinition = useMemo(
    () => BRAND_PALETTES.find((p) => p.id === selectedId) || BRAND_PALETTES[0],
    [selectedId],
  )

  const previewTheme = useMemo(
    () =>
      deriveThemeFromBranding({
        themePreset: selectedPalette.id,
        primaryColor: selectedPalette.primary,
        themeSecondaryColor: selectedPalette.primary,
        themeAccentColor: selectedPalette.accent,
        themeSoftSurface: selectedPalette.softSurface,
        themePageBackground: selectedPalette.pageBackground,
        themeFooterBackground: selectedPalette.primary,
        themeTextColor: selectedPalette.primary,
      }),
    [selectedPalette],
  )

  async function handleSave() {
    setSaving(true)
    setError(null)
    setToast(null)
    try {
      const updated = await saveSiteBrandingFields(
        mode,
        site as ManagedSiteSummary,
        {
          themePreset: selectedPalette.id,
          primaryColor: selectedPalette.primary,
          themeSecondaryColor: selectedPalette.primary,
          themeAccentColor: selectedPalette.accent,
          themeSoftSurface: selectedPalette.softSurface,
          themePageBackground: selectedPalette.pageBackground,
          themeFooterBackground: selectedPalette.primary,
          themeTextColor: selectedPalette.primary,
          themeGradient: `linear-gradient(135deg, ${selectedPalette.primary} 0%, ${selectedPalette.accent} 100%)`,
        },
      )
      onSiteUpdated(updated)
      setToast(`Đã lưu bảng màu "${selectedPalette.label}" cho ${site.name}.`)
      setTimeout(() => setToast(null), 4000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu bảng màu thương hiệu.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      data-testid="site-theme-palette-panel"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Palette size={16} className="text-brand-600" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">Giao diện & Màu thương hiệu</h2>
            <p className="text-xs text-slate-500">
              Chọn 1 trong 10 bảng màu đồng bộ toàn bộ Public Web của {site.name}. Độc lập với phiên bản bố cục ({site.ui_version || 'v1'}).
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="save-palette-btn"
          disabled={saving || !isDirty}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          <span>{saving ? 'Đang lưu...' : 'Lưu màu thương hiệu'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
      {toast && (
        <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-700">
          <Check size={14} />
          <span>{toast}</span>
        </div>
      )}

      {/* Grid 10 palettes */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {BRAND_PALETTES.map((palette) => {
          const active = palette.id === selectedId
          const swatches = [
            { label: 'Primary', hex: palette.primary },
            { label: 'Accent', hex: palette.accent },
            { label: 'Soft', hex: palette.softSurface },
            { label: 'Page', hex: palette.pageBackground },
            { label: 'White', hex: palette.white },
          ]
          return (
            <button
              key={palette.id}
              type="button"
              data-testid={`palette-card-${palette.id}`}
              aria-pressed={active}
              onClick={() => setSelectedId(palette.id)}
              className={`group flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-all ${
                active
                  ? 'border-slate-900 bg-slate-50/90 ring-2 ring-slate-900/15'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/40'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-xs font-bold text-slate-900">{palette.label}</span>
                {active && (
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
                    <Check size={10} />
                  </span>
                )}
              </div>

              {/* 5-color strip */}
              <div className="flex h-6 w-full overflow-hidden rounded-lg border border-slate-200/90">
                {swatches.map((s) => (
                  <div
                    key={s.label}
                    title={`${s.label}: ${s.hex}`}
                    className="h-full flex-1"
                    style={{ backgroundColor: s.hex }}
                  />
                ))}
              </div>

              <div className="flex flex-wrap gap-x-1.5 gap-y-0.5 font-mono text-[10px] text-slate-500">
                <span>{palette.primary}</span>
                <span>·</span>
                <span>{palette.accent}</span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Live Desktop / Mobile Preview */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-700">
            Xem trước thời gian thực: <span className="font-bold text-slate-900">{selectedPalette.label}</span>{' '}
            <span className="font-mono text-[11px] text-slate-500">
              ({selectedPalette.primary} / {selectedPalette.accent} / {selectedPalette.softSurface} / {selectedPalette.pageBackground})
            </span>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              data-testid="palette-preview-desktop-btn"
              onClick={() => setPreviewDevice('desktop')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                previewDevice === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Monitor size={12} />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              data-testid="palette-preview-mobile-btn"
              onClick={() => setPreviewDevice('mobile')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                previewDevice === 'mobile' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone size={12} />
              <span>Mobile</span>
            </button>
          </div>
        </div>

        <div className="flex justify-center">
          <div
            data-testid="palette-live-preview"
            data-preview-device={previewDevice}
            className={`overflow-hidden rounded-xl border transition-all ${
              previewDevice === 'mobile' ? 'w-[300px]' : 'w-full'
            }`}
            style={{
              backgroundColor: previewTheme.pageBackground,
              borderColor: previewTheme.borderStrong,
              color: previewTheme.primaryText,
            }}
          >
            {/* Mini Header */}
            <div
              className="flex items-center justify-between border-b px-3.5 py-2.5"
              style={{ backgroundColor: previewTheme.surface, borderColor: previewTheme.border }}
            >
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold" style={{ color: previewTheme.primary }}>
                  {site.name}
                </span>
                {previewDevice === 'desktop' && (
                  <span
                    className="border-b-2 pb-0.5 text-[11px] font-semibold"
                    style={{ borderColor: previewTheme.primary, color: previewTheme.primary }}
                  >
                    Danh sách xe
                  </span>
                )}
              </div>
              <span
                className="rounded-lg px-2.5 py-1 text-[10px] font-bold"
                style={{ backgroundColor: previewTheme.primary, color: previewTheme.onPrimary }}
              >
                Gọi tư vấn
              </span>
            </div>

            {/* Mini Filter + Cards */}
            <div className="space-y-2.5 p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="rounded-lg px-2.5 py-1 text-[10px] font-bold"
                  style={{ backgroundColor: previewTheme.primary, color: previewTheme.onPrimary }}
                >
                  Tất cả
                </span>
                <span
                  className="rounded-lg border px-2.5 py-1 text-[10px] font-semibold"
                  style={{
                    backgroundColor: previewTheme.surface,
                    borderColor: previewTheme.border,
                    color: previewTheme.primary,
                  }}
                >
                  Máy dầu
                </span>
                <span
                  className="rounded-lg px-2.5 py-1 text-[10px] font-bold"
                  style={{ backgroundColor: previewTheme.accent, color: previewTheme.onAccent }}
                >
                  Tìm xe
                </span>
              </div>

              <div className={`grid gap-2 ${previewDevice === 'mobile' ? 'grid-cols-1' : 'grid-cols-3'}`}>
                {['Kia Carnival', 'Hyundai Palisade', 'Genesis GV80'].slice(0, previewDevice === 'mobile' ? 1 : 3).map((model) => (
                  <div
                    key={model}
                    className="overflow-hidden rounded-xl border"
                    style={{ backgroundColor: previewTheme.surface, borderColor: previewTheme.borderStrong }}
                  >
                    <div
                      className="flex h-12 items-center justify-center text-[10px] font-semibold"
                      style={{ backgroundColor: previewTheme.softSurface, color: previewTheme.primaryText }}
                    >
                      Ảnh xe
                    </div>
                    <div className="p-2">
                      <div className="truncate text-[11px] font-bold" style={{ color: previewTheme.primaryText }}>
                        {model}
                      </div>
                      <div className="text-[10px]" style={{ color: previewTheme.secondaryText }}>
                        2023 · Dầu · 3.2 vạn
                      </div>
                      <div className="mt-1 text-[11px] font-extrabold" style={{ color: previewTheme.primary }}>
                        32.500.000 ₩
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Mini Footer */}
            <div
              className="px-3 py-2 text-center text-[10px] font-medium"
              style={{ backgroundColor: previewTheme.footerBackground, color: previewTheme.onPrimary }}
            >
              © {new Date().getFullYear()} {site.name}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
