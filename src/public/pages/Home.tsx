import { useEffect, useMemo, useState, useRef, useCallback, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownWideNarrow, ArrowUpDown, ArrowUpNarrowWide, Car, Check, PhoneCall, RotateCcw } from 'lucide-react'
import { getAllPublicImages, getPublicUpcomingVehicles, getPublicVehicles, publicVehiclePath, type PublicVehicle, type PublicVehicleImage } from '../publicApi'
import PublicHeader from '../components/PublicHeader'
import BannerCarousel from '../components/BannerCarousel'
import PublicVehicleFilter, { type PublicVehicleFilterRef, type QuickFuel } from '../components/PublicVehicleFilter'
import { formatPublicVehiclePrice, fuelLabel, hasPublicSellPrice } from '../format'
import { PUBLIC_BANNER_ENABLED } from '../contactConfig'
import { useBranding, useSiteSettings } from '../SiteSettingsContext'
import { useBuilderElementStyle, useDesignCustomText } from '../BuilderBridge'
import { trackPublicEvent } from '../analytics'
import { isVtAutoV2Template } from '../uiVersionRegistry'

type PriceSortOrder = 'default' | 'price_asc' | 'price_desc'

const PRICE_SORT_OPTIONS: { value: PriceSortOrder; label: string }[] = [
  { value: 'default', label: 'Mặc định' },
  { value: 'price_asc', label: 'Giá thấp đến cao' },
  { value: 'price_desc', label: 'Giá cao đến thấp' },
]

const QUICK_FUEL_OPTIONS_V1: { value: QuickFuel; label: string }[] = [
  { value: '', label: 'Tất cả' },
  { value: 'Xăng', label: 'Xe xăng' },
  { value: 'Ga', label: 'Xe ga' },
  { value: 'Dầu', label: 'Xe dầu' },
  { value: 'Hybrid', label: 'Hybrid' },
]

const QUICK_FUEL_OPTIONS_V2: { value: QuickFuel; label: string }[] = [
  { value: '', label: 'Tất cả' },
  { value: 'Xăng', label: 'Xăng' },
  { value: 'Ga', label: 'Ga' },
  { value: 'Dầu', label: 'Dầu' },
  { value: 'Hybrid', label: 'Hybrid' },
]

function sortVehiclesByPrice(list: PublicVehicle[], sort: PriceSortOrder): PublicVehicle[] {
  if (sort === 'default') return list
  return [...list].sort((a, b) => {
    const aHas = hasPublicSellPrice(a)
    const bHas = hasPublicSellPrice(b)
    if (!aHas && !bHas) return 0
    if (!aHas) return 1
    if (!bHas) return -1
    return sort === 'price_asc' ? a.sellPrice! - b.sellPrice! : b.sellPrice! - a.sellPrice!
  })
}

function VtAutoV2CardMeta({
  vehicle: v,
  nameStyle,
  specsStyle,
}: {
  vehicle: PublicVehicle
  nameStyle: CSSProperties
  specsStyle: CSSProperties
}) {
  const brandText = v.brand?.trim() || ''
  const yearText = v.year != null ? String(v.year) : ''
  return (
    <div className="space-y-0.5 sm:space-y-1">
      {/* Dòng 1: Tên xe in đậm, căn trái */}
      <div
        data-wb-id="vehicle-name"
        style={nameStyle}
        className="min-w-0 truncate text-left text-[12px] font-bold leading-snug text-slate-900 sm:text-sm md:text-[15px]"
        title={v.model}
      >
        {v.model}
      </div>
      {/* Dòng 2: Hãng xe căn sát trái, Năm sản xuất căn sát phải */}
      <div
        data-testid="vt-card-brand-year"
        className="flex min-h-[1rem] items-baseline justify-between gap-1 text-[10px] leading-4 text-slate-500 sm:min-h-[1.25rem] sm:text-xs sm:leading-5"
      >
        <span className="min-w-0 truncate text-left">
          {brandText || <span className="opacity-0" aria-hidden="true">—</span>}
        </span>
        <span className="shrink-0 whitespace-nowrap text-right tabular-nums">
          {yearText || <span className="opacity-0" aria-hidden="true">—</span>}
        </span>
      </div>
      {/* Dòng 3: Nhiên liệu căn sát trái, ODO căn sát phải */}
      <div
        data-wb-id="vehicle-specs"
        data-testid="vt-card-fuel-odo"
        style={specsStyle}
        className="flex min-h-[1rem] items-baseline justify-between gap-1 sm:min-h-[1.25rem]"
      >
        <span className={`min-w-0 truncate text-left text-[10px] leading-4 sm:text-xs sm:leading-5 ${specsStyle.color ? '' : 'text-slate-600'}`}>
          {fuelLabel(v.fuelType) ?? '—'}
        </span>
        <span className={`shrink-0 whitespace-nowrap text-right text-[10px] leading-4 tabular-nums sm:text-xs sm:leading-5 ${specsStyle.color ? '' : 'text-slate-500'}`}>
          {v.mileage ? `${v.mileage} vạn` : ''}
        </span>
      </div>
    </div>
  )
}

function VehicleCard({ vehicle: v, cover, isV1 }: { vehicle: PublicVehicle; cover?: PublicVehicleImage; isV1: boolean }) {
  const [imgError, setImgError] = useState(false)
  const { uiVersion } = useBranding()
  const isVtAutoV2 = isVtAutoV2Template(uiVersion)
  const cardStyle = useBuilderElementStyle('vehicle-card')
  const imageStyle = useBuilderElementStyle('vehicle-image')
  const nameStyle = useBuilderElementStyle('vehicle-name')
  const specsStyle = useBuilderElementStyle('vehicle-specs')
  const priceStyle = useBuilderElementStyle('vehicle-price')
  const brandYearText = [v.brand?.trim(), v.year != null ? String(v.year) : ''].filter(Boolean).join(' · ')

  if (isV1) {
    return (
      <Link
        to={publicVehiclePath(v)}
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
          <div className="flex min-h-[2rem] flex-col justify-start gap-0.5 sm:min-h-0 sm:flex-row sm:items-center sm:justify-between sm:gap-1">
            <span data-wb-id="vehicle-name" style={nameStyle} className="min-w-0 truncate text-[12px] font-bold leading-tight text-slate-900 sm:text-base" title={v.model}>{v.model}</span>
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
            {formatPublicVehiclePrice(v)}
          </div>
        </div>
      </Link>
    )
  }

  return (
    <Link
      to={publicVehiclePath(v)}
      data-wb-id="vehicle-card"
      style={cardStyle}
      className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white transition-colors hover:border-slate-300 active:scale-[0.99]"
    >
      <div data-wb-id="vehicle-image" style={imageStyle} className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-slate-100">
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
            <Car size={32} />
          </div>
        )}
        {v.isComingSoon && (
          <div className="vt-upcoming-badge absolute left-1.5 top-1.5 rounded-md bg-[var(--public-secondary,#14243e)]/95 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white sm:left-2 sm:top-2 sm:rounded-lg sm:px-2 sm:text-[10px]">
            SẮP VỀ
          </div>
        )}
      </div>
      <div className="public-card-accent shrink-0" aria-hidden="true" />
      <div className="flex flex-1 flex-col p-2 sm:p-3">
        {isVtAutoV2 ? (
          <VtAutoV2CardMeta vehicle={v} nameStyle={nameStyle} specsStyle={specsStyle} />
        ) : (
          <div className="space-y-0.5 sm:space-y-1">
            {/* Dòng 1: Tên xe in đậm */}
            <div
              data-wb-id="vehicle-name"
              style={nameStyle}
              className="min-w-0 truncate text-[12px] font-bold leading-snug text-slate-900 sm:text-sm md:text-[15px]"
              title={v.model}
            >
              {v.model}
            </div>
            {/* Dòng 2: Hãng xe + Năm sản xuất trên cùng một dòng */}
            <div className="min-h-[1rem] truncate text-[10px] leading-4 text-slate-500 sm:min-h-[1.25rem] sm:text-xs sm:leading-5">
              {brandYearText || <span className="opacity-0" aria-hidden="true">—</span>}
            </div>
            {/* Dòng 3: Nhiên liệu (trái) + ODO (phải) trên cùng một hàng */}
            <div
              data-wb-id="vehicle-specs"
              style={specsStyle}
              className="flex min-h-[1rem] items-baseline justify-between gap-1 sm:min-h-[1.25rem]"
            >
              <span className={`min-w-0 truncate text-[10px] leading-4 sm:text-xs sm:leading-5 ${specsStyle.color ? '' : 'text-slate-600'}`}>
                {fuelLabel(v.fuelType) ?? '—'}
              </span>
              <span className={`shrink-0 whitespace-nowrap text-[10px] leading-4 sm:text-xs sm:leading-5 ${specsStyle.color ? '' : 'text-slate-500'}`}>
                {v.mileage ? `${v.mileage} vạn` : ''}
              </span>
            </div>
          </div>
        )}
        {/* Dòng 4: Giá xe in đậm, căn trái cố định ở đáy thẻ */}
        <div
          data-wb-id="vehicle-price"
          style={priceStyle}
          className="mt-auto whitespace-nowrap pt-1.5 text-left text-[clamp(11px,3.1vw,13px)] font-extrabold tabular-nums tracking-tight text-[var(--public-secondary,#14243e)] sm:pt-2 sm:text-base md:text-[17px]"
        >
          {formatPublicVehiclePrice(v)}
        </div>
      </div>
    </Link>
  )
}

function UpcomingVehicleCard({
  vehicle: v,
  cover,
  onOpenCarRequest,
  isV1,
}: {
  vehicle: PublicVehicle
  cover?: PublicVehicleImage | null
  onOpenCarRequest?: () => void
  isV1: boolean
}) {
  const [imgError, setImgError] = useState(false)
  const siteSettings = useSiteSettings()
  const { uiVersion, isPreview, siteAttributionToken } = useBranding()
  const isVtAutoV2 = isVtAutoV2Template(uiVersion)
  const hideDuplicateContactPrice = isVtAutoV2 && !hasPublicSellPrice(v)
  const cardStyle = useBuilderElementStyle('vehicle-card')
  const imageStyle = useBuilderElementStyle('vehicle-image')
  const nameStyle = useBuilderElementStyle('vehicle-name')
  const specsStyle = useBuilderElementStyle('vehicle-specs')
  const priceStyle = useBuilderElementStyle('vehicle-price')
  const effectiveCover = cover || v.cover || null
  const brandYearText = [v.brand?.trim(), v.year != null ? String(v.year) : ''].filter(Boolean).join(' · ')

  if (isV1) {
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
              {formatPublicVehiclePrice(v)}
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

  return (
    <article
      data-testid={`upcoming-vehicle-card-${v.id}`}
      data-wb-id="vehicle-card"
      style={cardStyle}
      className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white transition-colors hover:border-slate-300"
    >
      <div data-wb-id="vehicle-image" style={imageStyle} className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-slate-100">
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
        <div className="vt-upcoming-badge absolute left-1.5 top-1.5 rounded-md bg-amber-500/95 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white sm:left-2 sm:top-2 sm:rounded-lg sm:px-2 sm:text-[10px]">
          Sắp về
        </div>
      </div>
      <div className="public-card-accent shrink-0" aria-hidden="true" />
      <div className="flex flex-1 flex-col p-2 sm:p-3">
        {isVtAutoV2 ? (
          <VtAutoV2CardMeta vehicle={v} nameStyle={nameStyle} specsStyle={specsStyle} />
        ) : (
          <div className="space-y-0.5 sm:space-y-1">
            <div
              data-wb-id="vehicle-name"
              style={nameStyle}
              className="min-w-0 truncate text-[12px] font-bold leading-snug text-slate-900 sm:text-sm md:text-[15px]"
              title={v.model}
            >
              {v.model}
            </div>
            <div className="min-h-[1rem] truncate text-[10px] leading-4 text-slate-500 sm:min-h-[1.25rem] sm:text-xs sm:leading-5">
              {brandYearText || <span className="opacity-0" aria-hidden="true">—</span>}
            </div>
            <div
              data-wb-id="vehicle-specs"
              style={specsStyle}
              className="flex min-h-[1rem] items-baseline justify-between gap-1 sm:min-h-[1.25rem]"
            >
              <span className={`min-w-0 truncate text-[10px] leading-4 sm:text-xs sm:leading-5 ${specsStyle.color ? '' : 'text-slate-600'}`}>
                {fuelLabel(v.fuelType) ?? '—'}
              </span>
              <span className={`shrink-0 whitespace-nowrap text-[10px] leading-4 sm:text-xs sm:leading-5 ${specsStyle.color ? '' : 'text-slate-500'}`}>
                {v.mileage ? `${v.mileage} vạn` : ''}
              </span>
            </div>
          </div>
        )}

        <div className={hideDuplicateContactPrice ? 'mt-auto pt-1.5 sm:pt-2' : 'mt-auto space-y-1.5 pt-1.5 sm:pt-2'}>
          {!hideDuplicateContactPrice && (
            <div
              data-wb-id="vehicle-price"
              style={priceStyle}
              className="whitespace-nowrap text-left text-[clamp(11px,3.1vw,13px)] font-extrabold tabular-nums tracking-tight text-[var(--public-secondary,#14243e)] sm:text-base md:text-[17px]"
            >
              {formatPublicVehiclePrice(v)}
            </div>
          )}

          {onOpenCarRequest ? (
            <button
              type="button"
              onClick={() => {
                trackPublicEvent('upcoming_vehicle_view', { isPreview, vehicleId: v.id, siteAttributionToken })
                onOpenCarRequest()
              }}
              className="public-theme-action inline-flex w-full items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[10px] font-semibold text-white transition-opacity hover:opacity-90 active:scale-[0.99] sm:rounded-lg sm:py-1.5 sm:text-xs"
            >
              <PhoneCall size={11} />
              <span>Liên hệ tư vấn</span>
            </button>
          ) : (
            <a
              href={siteSettings.phoneRaw ? `tel:${siteSettings.phoneRaw}` : '#footer-contact'}
              onClick={() => {
                trackPublicEvent('upcoming_vehicle_view', { isPreview, vehicleId: v.id, siteAttributionToken })
                if (siteSettings.phoneRaw) trackPublicEvent('contact_hotline', { isPreview, siteAttributionToken })
              }}
              className="public-theme-action inline-flex w-full items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[10px] font-semibold text-white transition-opacity hover:opacity-90 active:scale-[0.99] sm:rounded-lg sm:py-1.5 sm:text-xs"
            >
              <PhoneCall size={11} />
              <span>Liên hệ tư vấn</span>
            </a>
          )}
        </div>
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
  const { name: siteName, bannerEnabled, bannerImages, uiVersion } = useBranding()
  const isV1 = uiVersion.family === 'v1'
  const [vehicles, setVehicles] = useState<PublicVehicle[] | null>(null)
  const [upcomingList, setUpcomingList] = useState<PublicVehicle[]>([])
  const [filteredVehicles, setFilteredVehicles] = useState<PublicVehicle[] | null>(null)
  const [selectedFuel, setSelectedFuel] = useState<QuickFuel>('')
  const [searchInput, setSearchInput] = useState('')
  const [priceSort, setPriceSort] = useState<PriceSortOrder>('default')
  const [sortMenuOpen, setSortMenuOpen] = useState(false)
  const [images, setImages] = useState<PublicVehicleImage[]>([])
  const [loadError, setLoadError] = useState(false)
  const filterRef = useRef<PublicVehicleFilterRef>(null)
  const sortContainerRef = useRef<HTMLDivElement>(null)
  const searchBarStyle = useBuilderElementStyle('search-bar')
  const filterSectionStyle = useBuilderElementStyle('filter-section')
  const vehicleListingStyle = useBuilderElementStyle('vehicle-listing')
  const customText = useDesignCustomText()

  useEffect(() => {
    if (!sortMenuOpen) return
    function onPointerDown(e: MouseEvent) {
      if (sortContainerRef.current && !sortContainerRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false)
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSortMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [sortMenuOpen])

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

  const handleFilteredChange = useCallback((filtered: PublicVehicle[]) => {
    setFilteredVehicles(filtered)
  }, [])

  // Ảnh đầu tiên (sort_order nhỏ nhất) của mỗi xe = ảnh đại diện website
  const coverByVehicle = useMemo(() => {
    const map = new Map<string, PublicVehicleImage>()
    for (const img of images) {
      if (!map.has(img.vehicleId)) map.set(img.vehicleId, img)
    }
    return map
  }, [images])

  const visibleBannerImages = useMemo(() => {
    if (!PUBLIC_BANNER_ENABLED || !bannerEnabled) return []
    return bannerImages
  }, [bannerEnabled, bannerImages])

  const displayList = useMemo(() => {
    const base = filteredVehicles ?? availableVehicles ?? []
    return isV1 ? base : sortVehiclesByPrice(base, priceSort)
  }, [filteredVehicles, availableVehicles, priceSort, isV1])

  const fuelOptions = isV1 ? QUICK_FUEL_OPTIONS_V1 : QUICK_FUEL_OPTIONS_V2

  return (
    <>
    <div id="top" />
    <PublicHeader searchInput={searchInput} onSearchChange={setSearchInput} onOpenCarRequest={onOpenCarRequest} />
    <main className="public-theme-main bg-[var(--public-page-bg,#f5f7f9)]">
      {/* BANNER — ẩn hoàn toàn không để lại khoảng trống nếu tắt hoặc chưa có ảnh */}
      {visibleBannerImages.length > 0 && (
        <div className={isV1 ? 'mx-auto max-w-7xl px-3 pt-3 sm:px-6 sm:pt-5' : 'mx-auto max-w-7xl px-3 pt-2.5 sm:px-6 sm:pt-4'}>
          <BannerCarousel images={visibleBannerImages} siteName={siteName} />
        </div>
      )}

      <div className={isV1 ? 'mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-8' : 'mx-auto max-w-7xl px-3 py-3 sm:px-6 sm:py-6'}>
        {/* ======================================================== */}
        {/* SECTION 1: XE ĐANG CÓ (AVAILABLE VEHICLES) */}
        {/* ======================================================== */}
        <section id="available-vehicles" className={isV1 ? 'scroll-mt-36 md:scroll-mt-24' : 'scroll-mt-20 md:scroll-mt-24'}>
        {isV1 ? (
          <>
            {/* V1 TIÊU ĐỀ DANH SÁCH XE */}
            <div className="mb-3 sm:mb-4">
              <h1 className="text-lg sm:text-xl font-extrabold text-[var(--public-secondary,#14243e)]">
                {customText.listingHeading?.trim() || 'Danh sách xe'}
              </h1>
            </div>

            {/* V1 BỘ LỌC XE THÔNG MINH */}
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

            {/* V1 LỌC NHANH THEO NHIÊN LIỆU */}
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
                {fuelOptions.map(({ value, label }) => {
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
          </>
        ) : (
          <>
            {/* V2: 2. THANH TÌM KIẾM VÀ NÚT ICON BỘ LỌC */}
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
                  searchBarStyle={searchBarStyle}
                />
              </div>
            )}

            {/* V2: 3. TIÊU ĐỀ DANH SÁCH XE (TRÁI) & ICON SẮP XẾP GIÁ (PHẢI) */}
            <div className="mb-2.5 flex items-center justify-between gap-2 sm:mb-3">
              <h1 className="text-base font-extrabold text-[var(--public-secondary,#14243e)] sm:text-xl">
                {customText.listingHeading?.trim() || 'Danh sách xe'}
              </h1>
              {availableVehicles !== null && !loadError && (
                <div ref={sortContainerRef} className="relative">
                  <button
                    type="button"
                    data-testid="price-sort-button"
                    data-sort-state={priceSort}
                    aria-label="Sắp xếp theo giá"
                    aria-haspopup="menu"
                    aria-expanded={sortMenuOpen}
                    onClick={() => setSortMenuOpen((o) => !o)}
                    title={PRICE_SORT_OPTIONS.find((opt) => opt.value === priceSort)?.label || 'Sắp xếp theo giá'}
                    className={`flex h-9 w-9 touch-manipulation items-center justify-center rounded-xl border transition-colors sm:h-10 sm:w-10 ${
                      priceSort !== 'default'
                        ? 'border-[var(--public-primary,#14243e)] bg-[var(--public-primary-soft,#f3f5f8)] text-[var(--public-secondary,#14243e)]'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {priceSort === 'price_asc' ? (
                      <ArrowUpNarrowWide size={18} />
                    ) : priceSort === 'price_desc' ? (
                      <ArrowDownWideNarrow size={18} />
                    ) : (
                      <ArrowUpDown size={18} />
                    )}
                  </button>
                  {sortMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Tùy chọn sắp xếp giá"
                      data-testid="price-sort-menu"
                      className="absolute right-0 top-full z-30 mt-1.5 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg ring-1 ring-slate-900/5"
                    >
                      {PRICE_SORT_OPTIONS.map((opt) => {
                        const active = priceSort === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            onClick={() => {
                              setPriceSort(opt.value)
                              setSortMenuOpen(false)
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors sm:text-sm ${
                              active
                                ? 'bg-[var(--public-primary-soft,#f3f5f8)] text-[var(--public-secondary,#14243e)]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {active && <Check size={15} className="shrink-0 text-[var(--public-secondary,#14243e)]" />}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* V2: 4. LỌC NHANH THEO NHIÊN LIỆU — 5 NÚT GỌN TRÊN CÙNG 1 HÀNG */}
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
                className="mb-3 grid grid-cols-5 gap-1.5 sm:mb-4 sm:flex sm:flex-wrap sm:gap-2"
              >
                {fuelOptions.map(({ value, label }) => {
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
                      className={`h-9 min-w-0 touch-manipulation whitespace-nowrap rounded-lg border px-1 text-[12px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary,#14243e)] sm:h-10 sm:min-w-24 sm:px-4 sm:text-sm ${isSelected ? 'border-[var(--public-primary,#14243e)] bg-[var(--public-secondary,#14243e)] text-white' : 'border-slate-200 bg-white text-[var(--public-secondary,#14243e)] hover:border-[var(--public-primary,#14243e)] hover:bg-slate-50'}`}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
            )}
          </>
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
          <div data-wb-id="vehicle-listing" style={vehicleListingStyle} className={isV1 ? 'grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-4' : 'grid grid-cols-3 gap-2 sm:gap-3.5 lg:grid-cols-4'}>
            {displayList.map((v) => (
              <VehicleCard key={v.id} vehicle={v} cover={coverByVehicle.get(v.id)} isV1={isV1} />
            ))}
          </div>
        )}
        </section>

        {/* ======================================================== */}
        {/* SECTION 2: XE SẮP VỀ (UPCOMING / COMING SOON VEHICLES) */}
        {/* ======================================================== */}
        {!loadError && upcomingVehicles.length > 0 && (
          <section id="upcoming-vehicles" data-testid="upcoming-vehicles-section" className={isV1 ? 'mt-12 border-t border-slate-200/80 pt-8' : 'mt-8 border-t border-slate-200/80 pt-6 sm:mt-10 sm:pt-7'}>
            <div className={isV1 ? 'mb-4' : 'mb-3 sm:mb-4'}>
              <div className="flex items-center gap-2">
                <h2 className={isV1 ? 'text-lg font-extrabold text-[var(--public-secondary,#14243e)] sm:text-xl' : 'text-base font-extrabold text-[var(--public-secondary,#14243e)] sm:text-xl'}>
                  Xe sắp về
                </h2>
                <span
                  data-testid="upcoming-vehicles-count"
                  className={isV1 ? 'inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800' : 'inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 sm:px-2.5 sm:text-xs'}
                >
                  {upcomingVehicles.length} xe
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                Những mẫu xe đang chuẩn bị về. Liên hệ với chúng tôi để được tư vấn và cập nhật lịch xe về.
              </p>
            </div>

            {/* CATALOGUE XE SẮP VỀ (3 CỘT / 4 CỘT) */}
            <div className={isV1 ? 'grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-4' : 'grid grid-cols-3 gap-2 sm:gap-3.5 lg:grid-cols-4'}>
              {upcomingVehicles.map((v) => (
                <UpcomingVehicleCard
                  key={v.id}
                  vehicle={v}
                  cover={coverByVehicle.get(v.id)}
                  onOpenCarRequest={onOpenCarRequest}
                  isV1={isV1}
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

