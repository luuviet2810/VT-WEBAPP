import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { PublicLogo } from '../components/PublicHeader'
import {
  getPublicVehicle,
  publicVehiclePath,
  getPublicVehicleImages,
  getPublicOptionDefs,
  type PublicVehicle,
  type PublicVehicleImage,
} from '../publicApi'
import type { VehicleOptionDef } from '../../types'
import { formatPublicVehiclePrice, fuelLabel, mileageLabel } from '../format'
import Lightbox from '../components/Lightbox'
import VehiclePhotoGallery from '../components/VehiclePhotoGallery'

/**
 * Trang chi tiết xe — Public Web.
 * Header: ← Quay lại danh sách + Logo.
 * Gallery đầu trang (vuốt, 1/N, không crop, click → fullscreen) →
 * Thông tin xe → Option xe (label đọc từ vehicle_option_defs) →
 * "HÌNH ẢNH XE" full width, giữ nguyên tỷ lệ.
 */
export default function VehicleDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { pathname, search, hash } = useLocation()

  const [vehicle, setVehicle] = useState<PublicVehicle | null>(null)
  const [images, setImages] = useState<PublicVehicleImage[]>([])
  const [defs, setDefs] = useState<VehicleOptionDef[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [galleryIdx, setGalleryIdx] = useState(0)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setLoading(true)
    setNotFound(false)
    setVehicle(null)
    setImages([])
    setDefs(null)
    setGalleryIdx(0)
    setLightboxIndex(null)
    async function load() {
      try {
        const v = await getPublicVehicle(id!)
        if (cancelled) return
        if (!v) {
          setNotFound(true)
          setLoading(false)
          return
        }
        const canonicalPath = publicVehiclePath(v)
        if (canonicalPath !== pathname) {
          navigate(canonicalPath + search + hash, { replace: true })
          return
        }
        const imgs = await getPublicVehicleImages(v.id)
        if (cancelled) return
        setVehicle(v)
        setImages(imgs)
        setLoading(false)
        // Chỉ tải catalog option khi xe có option được tick
        if (v.options && v.options.length > 0) {
          try {
            const rows = await getPublicOptionDefs()
            if (!cancelled) setDefs(rows)
          } catch (err) {
            console.error('[PublicWeb] Failed to load option defs:', err)
          }
        }
      } catch (err) {
        console.error('[PublicWeb] Failed to load vehicle:', err)
        if (!cancelled) {
          setNotFound(true)
          setLoading(false)
        }
      }
    }
    load()
    return () => { cancelled = true }
  }, [id, pathname, search, hash, navigate])

  // Chỉ hiển thị option xe THỰC SỰ có — label từ DB, không hard-code
  const selectedOptions = useMemo(() => {
    if (!vehicle?.options?.length || !defs) return []
    const selectedKeys = new Set(vehicle.options)
    const groups: { label: string; items: VehicleOptionDef[] }[] = []
    for (const def of defs) {
      if (!selectedKeys.has(def.key)) continue
      let g = groups.find((x) => x.label === def.groupLabel)
      if (!g) {
        g = { label: def.groupLabel, items: [] }
        groups.push(g)
      }
      g.items.push(def)
    }
    return groups
  }, [vehicle, defs])

  return (
    <div className="flex min-h-screen flex-col bg-[var(--public-page-bg,#f5f7f9)]">
      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-3 py-2.5">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
            className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-[var(--public-secondary,#14243e)] hover:bg-slate-50"
          >
            <ChevronLeft size={18} /> Danh sách
          </button>
          <Link to="/" className="flex items-center">
            <PublicLogo />
          </Link>
        </div>
      </header>

      {loading && (
        <div className="flex flex-1 items-center justify-center py-24">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[var(--public-secondary,#14243e)] border-t-transparent" />
        </div>
      )}

      {notFound && !loading && (
        <div className="mx-auto max-w-3xl flex-1 px-4 py-20 text-center">
          <div className="text-base font-semibold text-slate-700">Xe không tồn tại hoặc đã được bán</div>
          <Link to="/" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[var(--public-secondary,#14243e)]">
            <ChevronLeft size={16} /> Xem danh sách xe
          </Link>
        </div>
      )}

      {vehicle && !loading && !notFound && (
        <main className="mx-auto w-full max-w-3xl flex-1">
          {/* ===== GALLERY ĐẦU TRANG — ảnh lớn + thumbnail ngang + xem tất cả ===== */}
          <VehiclePhotoGallery
            images={images}
            vehicleModel={vehicle.model}
            activeIndex={galleryIdx}
            onIndexChange={setGalleryIdx}
            onOpenLightbox={(i) => setLightboxIndex(i)}
          />

          {/* ===== THÔNG TIN XE ===== */}
          <section className="mx-3 mt-3 rounded-xl border border-slate-200 bg-white p-4 sm:mx-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="break-words text-xl font-extrabold leading-tight text-[var(--public-secondary,#14243e)] sm:text-2xl">{vehicle.model}</h1>
                  {vehicle.isComingSoon && (
                    <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-[var(--public-secondary,#14243e)]">
                      Sắp về
                    </span>
                  )}
                </div>
              </div>
              <div className="text-xl font-extrabold tabular-nums text-[var(--public-secondary,#14243e)] sm:text-2xl">
                {formatPublicVehiclePrice(vehicle)}
              </div>
            </div>

            {vehicle.isComingSoon && (
              <div className="mt-3.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[var(--public-secondary,#14243e)]">
                <div className="text-xs font-bold uppercase tracking-wide text-[var(--public-secondary,#14243e)]">Xe đang chuẩn bị về</div>
                <div className="mt-0.5 text-xs text-slate-600">
                  Mẫu xe này đang trên đường về. Quý khách vui lòng liên hệ trực tiếp với chúng tôi để được tư vấn và cập nhật lịch xe về sớm nhất.
                </div>
              </div>
            )}

            <dl className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200">
              {[
                { label: 'Hãng xe', value: vehicle.brand || '—' },
                { label: 'Năm sản xuất', value: vehicle.year != null ? String(vehicle.year) : '—' },
                { label: 'Nhiên liệu', value: fuelLabel(vehicle.fuelType) ?? '—' },
                { label: 'Số km', value: mileageLabel(vehicle.mileage) ?? '—' },
                { label: 'Màu sắc', value: vehicle.color || '—' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between px-4 py-3">
                  <dt className="text-sm text-slate-500">{row.label}</dt>
                  <dd className="text-sm font-semibold text-slate-800">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* ===== OPTION XE (chỉ option đã tick, label từ DB) ===== */}
          {selectedOptions.length > 0 && (
            <section className="mx-3 mt-3 rounded-xl border border-slate-200 bg-white p-4 sm:mx-4 sm:p-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[var(--public-secondary,#14243e)]">Trang bị</h2>
              <div className="space-y-3">
                {selectedOptions.map((g) => (
                  <div key={g.label}>
                    <div className="mb-1.5 text-xs font-semibold text-slate-500">{g.label}</div>
                    <div className="flex flex-wrap gap-2">
                      {g.items.map((opt) => (
                        <span
                          key={opt.key}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--public-border-tint,#d2dbe6)] bg-[var(--public-primary-soft,#f3f5f8)] px-3 py-1.5 text-xs font-medium text-[var(--public-secondary,#14243e)]"
                        >
                          <span className="text-[var(--public-secondary,#14243e)]">✓</span> {opt.label}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="h-6" />
        </main>
      )}

      {/* ===== LIGHTBOX FULLSCREEN ===== */}
      {lightboxIndex !== null && images.length > 0 && (
        <Lightbox
          images={images}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onIndexChange={setGalleryIdx}
        />
      )}
    </div>
  )
}

