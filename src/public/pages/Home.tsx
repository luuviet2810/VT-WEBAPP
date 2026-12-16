import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Car, PhoneCall, RotateCcw } from 'lucide-react'
import { getAllPublicImages, getPublicUpcomingVehicles, getPublicVehicles, type PublicVehicle, type PublicVehicleImage } from '../publicApi'
import PublicHeader from '../components/PublicHeader'
import BannerCarousel, { type BannerSlide } from '../components/BannerCarousel'
import PublicVehicleFilter, { type PublicVehicleFilterRef, type QuickFuel } from '../components/PublicVehicleFilter'
import { formatKRW, fuelLabel } from '../format'
import { PUBLIC_BANNER_ENABLED } from '../contactConfig'
import { useBranding, useSiteSettings } from '../SiteSettingsContext'
import { useBuilderElementStyle, useDesignCustomText } from '../BuilderBridge'
import { trackPublicEvent } from '../analytics'

const QUICK_FUEL_OPTIONS: { value: QuickFuel; label: string }[] = [
  { value: '', label: 'Tất cả' },
  { value: 'Xăng', label: 'Xe xăng' },
  { value: 'Ga', label: 'Xe ga' },
  { value: 'Dầu', label: 'Xe dầu' },
  { value: 'Hybrid', label: 'Hybrid' },
]

function VehicleCard({ vehicle: v, cover }: { vehicle: PublicVehicle; cover?: PublicVehicleImage }) {
  const [imgError, setImgError] = useState(false)
  const cardStyle = useBuilderElementStyle('vehicle-card')
  const imageStyle = useBuilderElementStyle('vehicle-image')
  const nameStyle = useBuilderElementStyle('vehicle-name')
  const specsStyle = useBuilderElementStyle('vehicle-specs')
  const priceStyle = useBuilderElementStyle('vehicle-price')
  return (
    <Link
      to={`/xe/${v.id}`}
      data-wb-id="vehicle-card"
      style={cardStyle}
      className="block min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition-all hover:border-slate-400 hover:shadow-md active:scale-[0.99]"
    >
      <div data-wb-id="vehicle-image" style={imageStyle} className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        {cover && !imgError ? (
          <img
            src={cover.thumbnail || cover.url}
            alt={v.model}
            style={{ objectFit: imageStyle.objectFit, objectPosition: imageStyle.objectPosition }}
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-300">
            <Car size={36} />
          </div>
        )}
        {v.isComingSoon && (
          <div className="absolute left-1.5 top-1.5 rounded-md bg-[var(--public-secondary,#14243e)]/95 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white shadow-xs backdrop-blur-xs sm:left-2 sm:top-2 sm:rounded-lg sm:px-2 sm:text-[10px]">
            SẮP VỀ
          </div>
        )}
      </div>
      <div className="public-card-accent" aria-hidden="true" />
      <div className="space-y-1 p-1.5 sm:p-3.5">
        {/* Dòng 1: Tên xe (trái, bold, truncate) + Năm (phải, không xuống dòng) */}
        <div className="flex min-h-[2rem] flex-col justify-start gap-0.5 sm:min-h-0 sm:flex-row sm:items-center sm:justify-between sm:gap-1">
          <span data-wb-id="vehicle-name" style={nameStyle} className="min-w-0 truncate text-[12px] font-bold leading-tight text-slate-900 sm:text-base" title={v.model}>{v.model}</span>
          {v.year != null && (
            <span className="shrink-0 whitespace-nowrap text-[11px] leading-tight text-slate-500 sm:text-sm">{v.year}</span>
          )}
        </div>
        {/* Dòng 1.5: Hãng xe — chỉ render khi có brand */}
        {v.brand && (
          <div className="truncate text-[11px] leading-tight text-slate-500 sm:text-sm">{v.brand}</div>
        )}
        {/* Dòng 2: Nhiên liệu (trái) + Km (phải) trên CÙNG hàng */}
        <div data-wb-id="vehicle-specs" style={specsStyle} className="flex flex-wrap items-baseline justify-between gap-x-1 gap-y-0">
          <span className={`min-w-0 truncate text-[11px] sm:text-sm ${specsStyle.color ? '' : 'text-slate-600'}`}>
            {fuelLabel(v.fuelType) ?? '—'}
          </span>
          {v.mileage && (
            <span className={`shrink-0 whitespace-nowrap text-[11px] sm:text-sm ${specsStyle.color ? '' : 'text-slate-500'}`}>
              {v.mileage} vạn
            </span>
          )}
        </div>
        {/* Dòng 3: Giá — formatKRW duy nhất, với xe sắp về luôn là "Liên hệ" */}
        <div data-wb-id="vehicle-price" style={priceStyle} className="whitespace-nowrap text-[clamp(10px,3vw,13px)] font-extrabold tabular-nums tracking-tight text-[var(--public-secondary,#14243e)] sm:text-lg">
          {v.isComingSoon ? 'Liên hệ' : formatKRW(v.sellPrice)}
        </div>
      </div>
    </Link>
  )
}

function UpcomingVehicleCard({
  vehicle: v,
  cover,
  onOpenCarRequest,
}: {
  vehicle: PublicVehicle
  cover?: PublicVehicleImage | null
  onOpenCarRequest?: () => void
}) {
  const [imgError, setImgError] = useState(false)
  const siteSettings = useSiteSettings()
  const { isPreview, siteAttributionToken } = useBranding()
  const cardStyle = useBuilderElementStyle('vehicle-card')
  const imageStyle = useBuilderElementStyle('vehicle-image')
  const nameStyle = useBuilderElementStyle('vehicle-name')
  const specsStyle = useBuilderElementStyle('vehicle-specs')
  const priceStyle = useBuilderElementStyle('vehicle-price')
  const effectiveCover = cover || v.cover || null

  return (
    <article
      data-testid={`upcoming-vehicle-card-${v.id}`}
      data-wb-id="vehicle-card"
      style={cardStyle}
      className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition-all hover:border-slate-300 hover:shadow-md"
    >
      <div data-wb-id="vehicle-image" style={imageStyle} className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        {effectiveCover && !imgError ? (
          <img
            src={effectiveCover.thumbnail || effectiveCover.url}
            alt={v.model}
            style={{ objectFit: imageStyle.objectFit, objectPosition: imageStyle.objectPosition }}
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center text-slate-400">
            <Car size={28} className="text-slate-300" />
            <span className="text-[10px] font-medium leading-tight text-slate-400 sm:text-xs">Đang cập nhật ảnh</span>
          </div>
        )}
        <div className="absolute left-1.5 top-1.5 rounded-md bg-amber-500/95 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white shadow-xs backdrop-blur-xs sm:left-2 sm:top-2 sm:rounded-lg sm:px-2 sm:text-[10px]">
          Sắp về
        </div>
      </div>
      <div className="public-card-accent" aria-hidden="true" />
      <div className="flex flex-1 flex-col justify-between space-y-1.5 p-1.5 sm:p-3.5">
        <div className="space-y-1">
          <div className="flex min-h-[2rem] flex-col justify-start gap-0.5 sm:min-h-0 sm:flex-row sm:items-center sm:justify-between sm:gap-1">
            <span data-wb-id="vehicle-name" style={nameStyle} className="min-w-0 truncate text-[12px] font-bold leading-tight text-slate-900 sm:text-base" title={v.model}>
              {v.model}
            </span>
            {v.year != null && (
              <span className="shrink-0 whitespace-nowrap text-[11px] leading-tight text-slate-500 sm:text-sm">{v.year}</span>
            )}
          </div>
          {v.brand && (
            <div className="truncate text-[11px] leading-tight text-slate-500 sm:text-sm">{v.brand}</div>
          )}
          <div data-wb-id="vehicle-specs" style={specsStyle} className="flex flex-wrap items-baseline justify-between gap-x-1 gap-y-0">
            <span className={`min-w-0 truncate text-[11px] sm:text-sm ${specsStyle.color ? '' : 'text-slate-600'}`}>
              {fuelLabel(v.fuelType) ?? '—'}
            </span>
            {v.mileage && (
              <span className={`shrink-0 whitespace-nowrap text-[11px] sm:text-sm ${specsStyle.color ? '' : 'text-slate-500'}`}>
                {v.mileage} vạn
              </span>
            )}
          </div>
          <div data-wb-id="vehicle-price" style={priceStyle} className="whitespace-nowrap text-[clamp(10px,3vw,13px)] font-extrabold tabular-nums tracking-tight text-[var(--public-secondary,#14243e)] sm:text-lg">
            {v.sellPrice != null ? formatKRW(v.sellPrice) : 'Liên hệ'}
          </div>
        </div>

        {onOpenCarRequest ? (
          <button
            type="button"
            onClick={() => {
              trackPublicEvent('upcoming_vehicle_view', { isPreview, vehicleId: v.id, siteAttributionToken })
              onOpenCarRequest()
            }}
            className="public-theme-action inline-flex w-full items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 active:scale-[0.99] sm:rounded-lg sm:py-2 sm:text-xs"
          >
            <PhoneCall size={12} />
            <span>Liên hệ tư vấn</span>
          </button>
        ) : (
          <a
            href={siteSettings.phoneRaw ? `tel:${siteSettings.phoneRaw}` : '#footer-contact'}
            onClick={() => {
              trackPublicEvent('upcoming_vehicle_view', { isPreview, vehicleId: v.id, siteAttributionToken })
              if (siteSettings.phoneRaw) trackPublicEvent('contact_hotline', { isPreview, siteAttributionToken })
            }}
            className="public-theme-action inline-flex w-full items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 active:scale-[0.99] sm:rounded-lg sm:py-2 sm:text-xs"
          >
            <PhoneCall size={12} />
            <span>Liên hệ tư vấn</span>
          </a>
        )}
      </div>
    </article>
  )
}

/**
 * Trang chính Public Web:
 * - Banner carousel
 * - Section 1: "XE ĐANG CÓ" (kèm bộ lọc thông minh độc lập)
 * - Section 2: "XE SẮP VỀ" (hiển thị các xe chuẩn bị về, giá luôn là "Liên hệ")
 */
export default function Home({ onOpenCarRequest }: { onOpenCarRequest?: () => void }) {
  const [vehicles, setVehicles] = useState<PublicVehicle[] | null>(null)
  const [upcomingList, setUpcomingList] = useState<PublicVehicle[]>([])
  const [filteredVehicles, setFilteredVehicles] = useState<PublicVehicle[] | null>(null)
  const [hasActiveFilters, setHasActiveFilters] = useState(false)
  const [selectedFuel, setSelectedFuel] = useState<QuickFuel>('')
  const [searchInput, setSearchInput] = useState('')
  const [images, setImages] = useState<PublicVehicleImage[]>([])
  const [loadError, setLoadError] = useState(false)
  const filterRef = useRef<PublicVehicleFilterRef>(null)
  const searchBarStyle = useBuilderElementStyle('search-bar')
  const filterSectionStyle = useBuilderElementStyle('filter-section')
  const vehicleListingStyle = useBuilderElementStyle('vehicle-listing')
  const customText = useDesignCustomText()

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const [vs, upcoming, imgs] = await Promise.all([
          getPublicVehicles(),
          getPublicUpcomingVehicles(),
          getAllPublicImages(),
        ])
        if (cancelled) return
        setVehicles(vs)
        setUpcomingList(upcoming)
        // Chỉ khởi tạo filteredVehicles cho danh sách xe đang có (không tính xe sắp về)
        const avail = vs.filter((v) => !v.isComingSoon)
        setFilteredVehicles(avail)
        setImages(imgs)
      } catch (err) {
        console.error('[PublicWeb] Failed to load vehicles:', err)
        if (!cancelled) setLoadError(true)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  // Phân loại xe: Xe đang có (Available) vs Xe sắp về (Coming Soon)
  const availableVehicles = useMemo(() => {
    if (!vehicles) return null
    return vehicles.filter((v) => !v.isComingSoon)
  }, [vehicles])

  const upcomingVehicles = useMemo(() => {
    const legacyComingSoon = vehicles ? vehicles.filter((v) => Boolean(v.isComingSoon)) : []
    if (upcomingList.length === 0) return legacyComingSoon
    const seen = new Set(upcomingList.map((v) => v.id))
    return [...upcomingList, ...legacyComingSoon.filter((v) => !seen.has(v.id))]
  }, [vehicles, upcomingList])

  const handleFilteredChange = useCallback((filtered: PublicVehicle[], active: boolean) => {
    setFilteredVehicles(filtered)
    setHasActiveFilters(active)
  }, [])

  // Ảnh đầu tiên (sort_order nhỏ nhất) của mỗi xe = ảnh đại diện website
  const coverByVehicle = useMemo(() => {
    const map = new Map<string, PublicVehicleImage>()
    for (const img of images) {
      if (!map.has(img.vehicleId)) map.set(img.vehicleId, img)
    }
    return map
  }, [images])

  const bannerSlides: BannerSlide[] = useMemo(() => {
    if (!PUBLIC_BANNER_ENABLED || !availableVehicles) return []
    const candidates = availableVehicles.filter((v) => coverByVehicle.has(v.id))
    // Chọn ngẫu nhiên tối đa 8 xe, không thay đổi thứ tự danh sách chính.
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
    }
    return candidates.slice(0, 8)
      .map((v) => ({ vehicle: v, image: coverByVehicle.get(v.id) }))
  }, [availableVehicles, coverByVehicle])

  const displayList = filteredVehicles ?? availableVehicles ?? []

  return (
    <>
    <div id="top" />
    <PublicHeader searchInput={searchInput} onSearchChange={setSearchInput} onOpenCarRequest={onOpenCarRequest} />
    <main className="public-theme-main bg-[#f5f7f9]">
      {/* BANNER */}
      {PUBLIC_BANNER_ENABLED && bannerSlides.length > 0 && <div className="mx-auto max-w-7xl px-3 pt-3 sm:px-6 sm:pt-5"><BannerCarousel slides={bannerSlides} /></div>}

      <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-8">
        {/* ======================================================== */}
        {/* SECTION 1: XE ĐANG CÓ (AVAILABLE VEHICLES) */}
        {/* ======================================================== */}
        <section id="available-vehicles" className="scroll-mt-36 md:scroll-mt-24">
        {/* TIÊU ĐỀ DANH SÁCH XE */}
        <div className="mb-3 sm:mb-4">
          <h1 className="text-lg sm:text-xl font-extrabold text-[var(--public-secondary,#14243e)]">
            {customText.listingHeading?.trim() || 'Danh sách xe'}
          </h1>
        </div>

        {/* BỘ LỌC XE THÔNG MINH (CHỈ ÁP DỤNG CHO XE ĐANG CÓ) */}
        {availableVehicles !== null && !loadError && (
          <div data-wb-id="search-bar" style={{ margin: searchBarStyle.margin, padding: searchBarStyle.padding }}>
            <PublicVehicleFilter
              ref={filterRef}
              vehicles={availableVehicles}
              onFilteredChange={handleFilteredChange}
              totalCount={availableVehicles.length}
              selectedFuel={selectedFuel}
              onFuelChange={setSelectedFuel}
              searchValue={searchInput}
              onSearchChange={setSearchInput}
              mobileSearchInHeader
              searchBarStyle={searchBarStyle}
            />
          </div>
        )}

        {/* Lọc nhanh theo nhiên liệu — kết hợp với tìm kiếm và bộ lọc nâng cao. */}
        {availableVehicles !== null && !loadError && (
          <div
            data-wb-id="filter-section"
            style={{
              gap: filterSectionStyle.gap,
              padding: filterSectionStyle.padding,
              margin: filterSectionStyle.margin,
            }}
            role="group"
            aria-label="Lọc nhanh theo nhiên liệu"
            className="mb-4 grid grid-cols-5 gap-1 sm:flex sm:flex-wrap sm:gap-2.5"
          >
            {QUICK_FUEL_OPTIONS.map(({ value, label }) => {
              const isSelected = selectedFuel === value
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedFuel(value)}
                  style={
                    isSelected
                      ? {
                          borderRadius: filterSectionStyle.borderRadius,
                          fontSize: filterSectionStyle.fontSize,
                          fontWeight: filterSectionStyle.fontWeight,
                          fontFamily: filterSectionStyle.fontFamily,
                        }
                      : {
                          backgroundColor: filterSectionStyle.backgroundColor,
                          color: filterSectionStyle.color,
                          borderColor: filterSectionStyle.borderColor,
                          borderRadius: filterSectionStyle.borderRadius,
                          fontSize: filterSectionStyle.fontSize,
                          fontWeight: filterSectionStyle.fontWeight,
                          fontFamily: filterSectionStyle.fontFamily,
                          opacity: filterSectionStyle.opacity,
                        }
                  }
                  className={`min-h-11 min-w-0 touch-manipulation whitespace-nowrap rounded-lg border px-1 text-[12px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary,#14243e)] sm:min-w-28 sm:px-5 sm:text-sm ${isSelected ? 'border-[var(--public-primary,#14243e)] bg-[var(--public-secondary,#14243e)] text-white' : 'border-slate-200 bg-white text-[var(--public-secondary,#14243e)] hover:border-[var(--public-primary,#14243e)] hover:bg-slate-100'}`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}

        {/* LỖI TẢI DỮ LIỆU */}
        {loadError && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Chưa tải được danh sách xe. Vui lòng thử lại.
          </div>
        )}

        {/* CHƯA CÓ XE NÀO ĐƯỢC CÔNG KHAI */}
        {!loadError && availableVehicles !== null && availableVehicles.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <Car size={32} className="mx-auto text-slate-300" />
            <div className="mt-2 text-sm font-medium text-slate-500">Chưa có xe hiển thị</div>
            <div className="mt-0.5 text-xs text-slate-400">Vui lòng quay lại sau</div>
          </div>
        )}

        {/* LOADING SKELETON */}
        {vehicles === null && !loadError && (
          <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="aspect-[4/3] w-full animate-pulse bg-slate-100" />
                <div className="space-y-2 p-3.5">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* EMPTY STATE KHI BỘ LỌC KHÔNG CÓ KẾT QUẢ */}
        {!loadError && availableVehicles !== null && availableVehicles.length > 0 && displayList.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-50 text-slate-400">
              <Car size={30} />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-800">Không tìm thấy xe phù hợp</h3>
            <p className="mt-1 text-xs text-slate-500">
              Rất tiếc, không có xe nào khớp với tiêu chí tìm kiếm hoặc bộ lọc hiện tại.
            </p>
            <button
              type="button"
              onClick={() => filterRef.current?.reset()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--public-secondary,#14243e)] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:opacity-90 active:scale-95"
            >
              <RotateCcw size={14} />
              <span>Xóa bộ lọc</span>
            </button>
          </div>
        )}

        {/* CATALOGUE XE ĐANG CÓ (3 CỘT) */}
        {!loadError && displayList.length > 0 && (
          <div data-wb-id="vehicle-listing" style={vehicleListingStyle} className="grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-4">
            {displayList.map((v) => (
              <VehicleCard key={v.id} vehicle={v} cover={coverByVehicle.get(v.id)} />
            ))}
          </div>
        )}
        </section>

        {/* ======================================================== */}
        {/* SECTION 2: XE SẮP VỀ (UPCOMING / COMING SOON VEHICLES) */}
        {/* ======================================================== */}
        {!loadError && upcomingVehicles.length > 0 && (
          <section id="upcoming-vehicles" data-testid="upcoming-vehicles-section" className="mt-12 border-t border-slate-200/80 pt-8">
            <div className="mb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold text-[var(--public-secondary,#14243e)] sm:text-xl">
                  Xe sắp về
                </h2>
                <span
                  data-testid="upcoming-vehicles-count"
                  className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800"
                >
                  {upcomingVehicles.length} xe
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                Những mẫu xe đang chuẩn bị về. Liên hệ với chúng tôi để được tư vấn và cập nhật lịch xe về.
              </p>
            </div>

            {/* CATALOGUE XE SẮP VỀ (3 CỘT / 4 CỘT) */}
            <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-4">
              {upcomingVehicles.map((v) => (
                <UpcomingVehicleCard
                  key={v.id}
                  vehicle={v}
                  cover={coverByVehicle.get(v.id)}
                  onOpenCarRequest={onOpenCarRequest}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
    </>
  )
}
