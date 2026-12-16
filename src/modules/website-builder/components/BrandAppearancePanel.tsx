import { useState } from 'react'
import { ImagePlus, Loader2, Palette, Trash2 } from 'lucide-react'
import { uploadBuilderAsset, type BuilderBrandState } from '../services/builderApi'

interface BrandAppearancePanelProps {
  mode: 'admin' | 'partner'
  siteId: string
  brand: BuilderBrandState
  onUpdateBrand: (patch: Partial<BuilderBrandState>, label?: string) => void
}

function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (val: string) => void
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={value || '#14243e'}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-7 cursor-pointer rounded border border-slate-200"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-20 rounded border border-slate-200 px-1.5 py-1 text-xs font-mono uppercase text-slate-700"
        />
      </div>
    </div>
  )
}

export default function BrandAppearancePanel({
  mode,
  siteId,
  brand,
  onUpdateBrand,
}: BrandAppearancePanelProps) {
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const handleLogoUpload = async (file: File | null) => {
    if (!file) return
    setUploadingLogo(true)
    setUploadError(null)
    try {
      const url = await uploadBuilderAsset(mode, siteId, 'logoUrl', file)
      if (url) onUpdateBrand({ logoUrl: url }, 'Tải logo mới')
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Lỗi tải logo')
    } finally {
      setUploadingLogo(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
          <Palette size={14} className="text-blue-600" />
          <span>Nhận diện thương hiệu</span>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Tên hiển thị website</label>
          <input
            type="text"
            value={brand.name}
            onChange={(e) => onUpdateBrand({ name: e.target.value }, 'Đổi tên website')}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Slogan / Khẩu hiệu</label>
          <input
            type="text"
            value={brand.tagline}
            onChange={(e) => onUpdateBrand({ tagline: e.target.value }, 'Đổi slogan')}
            placeholder="vd: Xe đẹp chuẩn chất lượng"
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Logo website</label>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              {uploadingLogo ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
              <span>{uploadingLogo ? 'Đang tải...' : 'Tải logo'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleLogoUpload(e.target.files?.[0] || null)}
              />
            </label>
            {brand.logoUrl && (
              <button
                type="button"
                onClick={() => onUpdateBrand({ logoUrl: '' }, 'Xóa logo')}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
              >
                <Trash2 size={12} />
                <span>Xóa</span>
              </button>
            )}
          </div>
          {uploadError && <p className="mt-1 text-[11px] text-rose-600">{uploadError}</p>}
          {brand.logoUrl && (
            <div className="mt-2 flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50 p-2">
              <img src={brand.logoUrl} alt="Logo" style={{ height: `${brand.logoHeight}px` }} className="max-w-[160px] object-contain" />
              <div className="flex-1">
                <label className="block text-[11px] font-medium text-slate-500">
                  Chiều cao logo: {brand.logoHeight}px
                </label>
                <input
                  type="range"
                  min={24}
                  max={96}
                  value={brand.logoHeight}
                  onChange={(e) => onUpdateBrand({ logoHeight: Number(e.target.value) }, 'Đổi kích thước logo')}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wide text-slate-700">Bảng màu chủ đạo</div>
        <ColorRow
          label="Màu chính (Primary)"
          value={brand.primaryColor}
          onChange={(v) => onUpdateBrand({ primaryColor: v }, 'Đổi màu chính')}
        />
        <ColorRow
          label="Màu nhấn / Header (Secondary)"
          value={brand.secondaryColor}
          onChange={(v) => onUpdateBrand({ secondaryColor: v }, 'Đổi màu nhấn')}
        />
        <ColorRow
          label="Màu nổi bật (Accent)"
          value={brand.accentColor}
          onChange={(v) => onUpdateBrand({ accentColor: v }, 'Đổi màu accent')}
        />
        <ColorRow
          label="Màu nền trang"
          value={brand.pageBackground}
          onChange={(v) => onUpdateBrand({ pageBackground: v }, 'Đổi màu nền trang')}
        />
        <ColorRow
          label="Màu nền Footer"
          value={brand.footerBackground}
          onChange={(v) => onUpdateBrand({ footerBackground: v }, 'Đổi màu nền Footer')}
        />
      </div>
    </div>
  )
}
