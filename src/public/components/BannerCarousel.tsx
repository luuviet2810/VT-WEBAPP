import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import type { PublicVehicle, PublicVehicleImage } from '../publicApi'
import { formatKRW, fuelLabel, mileageLabel } from '../format'

export interface BannerSlide {
  vehicle: PublicVehicle
  image?: PublicVehicleImage
}

const AUTOPLAY_MS = 4000

/**
 * Carousel đầu trang — scroll-snap native (vuốt mượt trên mobile),
 * tự chuyển slide, indicator "n / N" + dots. Chỉ nhận xe public
 * (dữ liệu do Home fetch từ public_vehicles).
 */
export default function BannerCarousel({ slides }: { slides: BannerSlide[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const idxRef = useRef(0)
  const [idx, setIdx] = useState(0)
  const n = slides.length
  const [paused, setPaused] = useState(false)

  function goTo(i: number) {
    const el = ref.current
    if (!el || n < 1) return
    const next = (i + n) % n
    el.scrollTo({ left: next * el.clientWidth, behavior: Math.abs(next - idxRef.current) > 1 ? 'auto' : 'smooth' })
  }

  // Auto-advance
  useEffect(() => {
    if (n < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const timer = setInterval(() => {
      const el = ref.current
      if (!el) return
      const next = (idxRef.current + 1) % n
      el.scrollTo({ left: next * el.clientWidth, behavior: next === 0 ? 'auto' : 'smooth' })
    }, AUTOPLAY_MS)
    return () => clearInterval(timer)
  }, [n, paused])

  // Keep the selected vehicle aligned when viewport size/orientation changes.
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let lastWidth = el.clientWidth
    const observer = new ResizeObserver(() => {
      const width = el.clientWidth
      if (!width || width === lastWidth) return
      lastWidth = width
      el.scrollTo({ left: idxRef.current * width, behavior: 'auto' })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  function handleScroll() {
    const el = ref.current
    if (!el) return
    if (!el.clientWidth) return
    const i = Math.max(0, Math.min(n - 1, Math.round(el.scrollLeft / el.clientWidth)))
    if (i !== idxRef.current) {
      idxRef.current = i
      setIdx(i)
    }
  }

  if (n === 0) return null

  return (
    <div data-testid="public-banner" className="relative overflow-hidden rounded-xl bg-[#14243e] md:rounded-2xl">
      <div
        ref={ref}
        onScroll={handleScroll}
        className="flex snap-x snap-mandatory overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map(({ vehicle: v, image }) => (
          <Link key={v.id} to={`/xe/${v.id}`} className="relative w-full min-w-0 flex-none snap-center">
            <div data-testid="banner-slide" className="grid aspect-[16/9] min-h-[156px] max-h-[220px] w-full grid-cols-[minmax(0,44fr)_minmax(0,56fr)] overflow-hidden bg-[#14243e] md:aspect-[3/1] md:min-h-[228px] md:max-h-[360px] md:grid-cols-[minmax(0,40fr)_minmax(0,60fr)]">
              <div className="flex min-h-0 min-w-0 flex-col justify-center gap-1 px-3 py-2 sm:px-5 md:gap-3 md:px-10 lg:px-14">
                <div className="hidden text-xs font-semibold uppercase tracking-[0.18em] text-white/70 md:block">Xe tại VT AUTO</div>
                <div className="line-clamp-2 break-words text-[clamp(14px,4vw,19px)] font-extrabold leading-tight text-white md:text-3xl lg:text-4xl">{[v.brand, v.model].filter(Boolean).join(" ")}</div>
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-snug text-white/90 sm:text-xs md:text-sm">
                  {v.year != null && <span>{v.year}</span>}
                  {fuelLabel(v.fuelType) && <span>{v.year != null ? '· ' : ''}{fuelLabel(v.fuelType)}</span>}
                  {mileageLabel(v.mileage) && <span className="w-full md:w-auto">{mileageLabel(v.mileage)}</span>}
                </div>
                <div className="whitespace-nowrap text-[clamp(12px,3.6vw,18px)] font-extrabold leading-tight tracking-tight text-white md:text-2xl lg:text-3xl">{formatKRW(v.sellPrice)}</div>
                <span className="mt-1 w-fit text-[11px] font-medium text-white/85 md:rounded-lg md:bg-white md:px-4 md:py-2 md:text-sm md:font-semibold md:text-[#14243e]">Xem chi tiết ›</span>
              </div>
              {/* Preserve every source pixel. Fill only the unused background with a blurred copy. */}
              <div data-testid="banner-photo-frame" className="relative min-h-0 min-w-0 overflow-hidden bg-slate-200">
                {image ? (
                  <>
                    <img src={image.url} alt="" aria-hidden="true" loading="lazy" decoding="async" className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl" />
                    <img data-testid="banner-photo" src={image.url} alt={v.model} className="relative h-full w-full object-contain" loading={v.id === slides[0]?.vehicle.id ? 'eager' : 'lazy'} decoding="async" />
                  </>
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">Chưa có ảnh</div>
                )}
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Controls in their own compact strip: no overlap with photos or metadata. */}
      {n > 1 && (
        <div className="relative flex h-10 items-center justify-center border-t border-white/10 bg-[#14243e] md:h-11">
          <span className="absolute left-3 text-[10px] font-semibold tabular-nums text-white/75 md:left-5 md:text-xs">{idx + 1} / {n}</span>
          <button type="button" aria-label="Xe trước" onClick={() => goTo(idxRef.current - 1)} className="absolute left-20 hidden h-10 w-10 items-center justify-center rounded-md text-white hover:bg-white/10 md:flex"><ChevronLeft size={20} /></button>
          <button type="button" aria-label="Xe tiếp theo" onClick={() => goTo(idxRef.current + 1)} className="absolute right-16 hidden h-10 w-10 items-center justify-center rounded-md text-white hover:bg-white/10 md:flex"><ChevronRight size={20} /></button>
          <div className="flex items-center">
            {slides.map((s, i) => (
              <button key={s.vehicle.id} type="button" aria-label={`Slide ${i + 1}`} aria-current={i === idx ? 'true' : undefined} onClick={() => goTo(i)} className="flex h-10 w-5 items-center justify-center rounded-md md:w-7">
                <span className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-3.5 bg-white' : 'w-1.5 bg-white/50'}`} />
              </button>
            ))}
          </div>
          <button type="button" aria-label={paused ? 'Chạy slideshow' : 'Tạm dừng slideshow'} onClick={() => setPaused(p => !p)} className="absolute right-1 flex h-10 w-10 items-center justify-center rounded-md text-white hover:bg-white/10 md:right-3">{paused ? <Play size={15} /> : <Pause size={15} />}</button>
        </div>
      )}
    </div>
  )
}
