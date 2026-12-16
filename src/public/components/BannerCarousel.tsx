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

function vehicleTitle(v: PublicVehicle): string {
  const model = v.model.trim()
  const brand = v.brand?.trim() ?? ''
  if (!brand || model.toLowerCase() === brand.toLowerCase() || model.toLowerCase().startsWith(brand.toLowerCase() + ' ')) return model
  return [brand, model].filter(Boolean).join(' ')
}

function PreviewTile({ slide, direction, onClick }: { slide: BannerSlide; direction: 'prev' | 'next'; onClick: () => void }) {
  const { vehicle, image } = slide
  return (
    <button type="button" data-testid="banner-neighbor" aria-label={direction === 'prev' ? 'Xem trước: ' + vehicleTitle(vehicle) : 'Xem tiếp: ' + vehicleTitle(vehicle)}
      onClick={onClick} className="group relative min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-colors hover:border-[var(--public-primary,#14243e)] focus-visible:outline-[var(--public-primary,#14243e)]">
      <div className="flex aspect-[4/3] max-h-[208px] w-full items-center justify-center overflow-hidden bg-[#f5f7f9]">
        {image && <img src={image.thumbnail || image.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />}
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <span className="min-w-0 truncate text-xs font-semibold text-slate-600">{vehicleTitle(vehicle)}</span>
        <span className="shrink-0 text-[var(--public-secondary,#14243e)]">{direction === 'prev' ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}</span>
      </div>
    </button>
  )
}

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

  const showNeighbors = n >= 3
  const previous = (idx + n - 1) % n
  const following = (idx + 1) % n

  return (
    <section
      aria-label="Xe nổi bật"
      data-testid="public-banner"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
    >
      <div className={`items-center gap-3 md:px-4 md:pt-4 ${showNeighbors ? 'md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)_minmax(0,1fr)]' : 'md:mx-auto md:max-w-2xl'}`}>
        {showNeighbors && (
          <div className="hidden md:block">
            <PreviewTile slide={slides[previous]} direction="prev" onClick={() => goTo(previous)} />
          </div>
        )}
        <div ref={ref} onScroll={handleScroll} className="flex min-w-0 snap-x snap-mandatory overflow-x-auto rounded-xl [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {slides.map(({ vehicle: v, image }) => (
            <Link key={v.id} to={`/xe/${v.id}`} className="block w-full min-w-0 flex-none snap-center" data-testid="banner-slide">
              <div data-testid="banner-photo-frame" className="relative flex aspect-[16/10] max-h-[220px] w-full items-center justify-center overflow-hidden bg-[#f5f7f9] md:max-h-[250px] md:rounded-xl">
                {image ? (
                  <img data-testid="banner-photo" src={image.url} alt={vehicleTitle(v)} className="h-full w-full object-contain" loading={v.id === slides[0]?.vehicle.id ? 'eager' : 'lazy'} decoding="async" />
                ) : (
                  <span className="text-xs text-slate-500">Chưa có ảnh</span>
                )}
              </div>
              <div data-testid="banner-metadata" className="flex min-h-[76px] items-center justify-between gap-2 px-3 py-2.5 md:px-2 md:py-3">
                <div className="min-w-0">
                  <div className="truncate text-base font-extrabold leading-tight text-[var(--public-secondary,#14243e)] md:text-xl" title={vehicleTitle(v)}>{vehicleTitle(v)}</div>
                  <div className="mt-1 flex flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] leading-snug text-slate-600 md:text-xs">
                    {[v.year, fuelLabel(v.fuelType), mileageLabel(v.mileage)].filter(x => x != null && x !== '').map((value, i) => <span key={i}>{i > 0 ? '· ' : ''}{value}</span>)}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="whitespace-nowrap text-[clamp(13px,3.7vw,17px)] font-extrabold tracking-tight text-[var(--public-secondary,#14243e)] md:text-lg">{formatKRW(v.sellPrice)}</div>
                  <span className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-600">Chi tiết <ChevronRight size={13} /></span>
                </div>
              </div>
            </Link>
          ))}
        </div>
        {showNeighbors && (
          <div className="hidden md:block">
            <PreviewTile slide={slides[following]} direction="next" onClick={() => goTo(following)} />
          </div>
        )}
      </div>

      {n > 1 && (
        <div className="relative flex h-10 items-center justify-center border-t border-slate-100 bg-white">
          <span className="absolute left-3 text-[11px] font-semibold tabular-nums text-slate-500 md:left-5">{idx + 1} / {n}</span>
          <button type="button" aria-label="Xe trước" onClick={() => goTo(idxRef.current - 1)} className="absolute left-20 hidden h-10 w-10 items-center justify-center rounded-md text-[var(--public-secondary,#14243e)] hover:bg-slate-100 md:flex"><ChevronLeft size={19} /></button>
          <button type="button" aria-label="Xe tiếp theo" onClick={() => goTo(idxRef.current + 1)} className="absolute right-16 hidden h-10 w-10 items-center justify-center rounded-md text-[var(--public-secondary,#14243e)] hover:bg-slate-100 md:flex"><ChevronRight size={19} /></button>
          <div className="flex items-center">
            {slides.map((s, i) => (
              <button key={s.vehicle.id} type="button" aria-label={`Slide ${i + 1}`} aria-current={i === idx ? 'true' : undefined} onClick={() => goTo(i)} className="flex h-10 w-5 items-center justify-center rounded-md md:w-7">
                <span className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-3.5 bg-[var(--public-secondary,#14243e)]' : 'w-1.5 bg-slate-300'}`} />
              </button>
            ))}
          </div>
          <button type="button" aria-label={paused ? 'Chạy slideshow' : 'Tạm dừng slideshow'} onClick={() => setPaused(p => !p)} className="absolute right-1 flex h-10 w-10 items-center justify-center rounded-md text-[var(--public-secondary,#14243e)] hover:bg-slate-100 md:right-3">{paused ? <Play size={15} /> : <Pause size={15} />}</button>
        </div>
      )}
    </section>
  )
}
