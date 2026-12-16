import { useState } from 'react'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import type {
  BackgroundAttachmentMode,
  BackgroundPositionMode,
  BackgroundSizeMode,
} from '../../../public/themeUtils'
import { uploadBuilderAsset, type BuilderBrandState } from '../services/builderApi'

interface BackgroundLibraryPanelProps {
  mode: 'admin' | 'partner'
  siteId: string
  brand: BuilderBrandState
  onUpdateBrand: (patch: Partial<BuilderBrandState>, label?: string) => void
}

type BgField = 'bgHeaderUrl' | 'bgDesktopUrl' | 'bgMobileUrl' | 'bgFooterUrl'

export default function BackgroundLibraryPanel({
  mode,
  siteId,
  brand,
  onUpdateBrand,
}: BackgroundLibraryPanelProps) {
  const [uploading, setUploading] = useState<BgField | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleUpload = async (field: BgField, file: File | null, label: string) => {
    if (!file) return
    setUploading(field)
    setError(null)
    try {
      const url = await uploadBuilderAsset(mode, siteId, field, file)
      if (url) onUpdateBrand({ [field]: url }, `Tải ${label}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tải ảnh nền thất bại')
    } finally {
      setUploading(null)
    }
  }

  const slots: { field: BgField; label: string; hint: string; url: string }[] = [
    { field: 'bgDesktopUrl', label: 'Ảnh nền Desktop', hint: 'Khuyến nghị 1920x1080', url: brand.bgDesktopUrl },
    { field: 'bgMobileUrl', label: 'Ảnh nền Mobile', hint: 'Khuyến nghị 750x1334', url: brand.bgMobileUrl },
    { field: 'bgHeaderUrl', label: 'Ảnh nền Header', hint: 'Thanh đầu trang', url: brand.bgHeaderUrl },
    { field: 'bgFooterUrl', label: 'Ảnh nền Footer', hint: 'Chân trang', url: brand.bgFooterUrl },
  ]

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {slots.map((slot) => (
          <div key={slot.field} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-800">{slot.label}</div>
                <div className="text-[11px] text-slate-400">{slot.hint}</div>
              </div>
              {slot.url && (
                <button
                  type="button"
                  onClick={() => onUpdateBrand({ [slot.field]: '' }, `Xóa ${slot.label}`)}
                  className="rounded p-1 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>

            {slot.url ? (
              <img src={slot.url} alt={slot.label} className="h-24 w-full rounded-lg border border-slate-100 object-cover" />
            ) : (
              <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-[11px] text-slate-400">
                Chưa có ảnh nền
              </div>
            )}

            <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              {uploading === slot.field ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
              <span>{uploading === slot.field ? 'Đang tải...' : 'Chọn ảnh'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleUpload(slot.field, e.target.files?.[0] || null, slot.label)}
              />
            </label>
          </div>
        ))}
      </div>

      {/* Tinh chỉnh hiển thị ảnh nền */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 text-xs">
        <div className="font-bold uppercase tracking-wide text-slate-700">Tùy chỉnh hiển thị ảnh nền</div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Độ rõ ảnh nền: {brand.bgOpacity}%</label>
            <input
              type="range"
              min={0}
              max={100}
              value={brand.bgOpacity}
              onChange={(e) => onUpdateBrand({ bgOpacity: Number(e.target.value) }, 'Đổi độ rõ ảnh nền')}
              className="w-full accent-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Độ mờ (Blur): {brand.bgBlur}px</label>
            <input
              type="range"
              min={0}
              max={16}
              value={brand.bgBlur}
              onChange={(e) => onUpdateBrand({ bgBlur: Number(e.target.value) }, 'Đổi độ mờ ảnh nền')}
              className="w-full accent-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Kích thước</label>
            <select
              value={brand.bgSize}
              onChange={(e) => onUpdateBrand({ bgSize: e.target.value as BackgroundSizeMode })}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
            >
              <option value="cover">Phủ kín (Cover)</option>
              <option value="contain">Vừa khung (Contain)</option>
              <option value="auto">Tự động</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Vị trí</label>
            <select
              value={brand.bgPosition}
              onChange={(e) => onUpdateBrand({ bgPosition: e.target.value as BackgroundPositionMode })}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
            >
              <option value="center">Giữa</option>
              <option value="top">Trên</option>
              <option value="bottom">Dưới</option>
              <option value="left">Trái</option>
              <option value="right">Phải</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Cuộn</label>
            <select
              value={brand.bgAttachment}
              onChange={(e) => onUpdateBrand({ bgAttachment: e.target.value as BackgroundAttachmentMode })}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
            >
              <option value="scroll">Cuộn theo trang</option>
              <option value="fixed">Cố định (Parallax)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Lớp phủ màu (Overlay)</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={brand.bgOverlayColor}
                onChange={(e) => onUpdateBrand({ bgOverlayColor: e.target.value })}
                className="h-7 w-7 cursor-pointer rounded border border-slate-200"
              />
              <input
                type="range"
                min={0}
                max={90}
                value={brand.bgOverlayOpacity}
                onChange={(e) => onUpdateBrand({ bgOverlayOpacity: Number(e.target.value) })}
                className="flex-1 accent-blue-600"
              />
              <span className="w-8 text-right text-[11px] font-semibold">{brand.bgOverlayOpacity}%</span>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              Độ rõ ảnh Footer: {brand.bgFooterOpacity}%
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={brand.bgFooterOpacity}
              onChange={(e) => onUpdateBrand({ bgFooterOpacity: Number(e.target.value) })}
              className="w-full accent-blue-600"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
