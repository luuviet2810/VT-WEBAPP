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
    <div className={`relative overflow-hidden rounded-xl bg-[#14243e] sm:rounded-2xl ${n > 1 ? "pb-10 sm:pb-0" : ""}`}>
      <div
        ref={ref}
        onScroll={handleScroll}
        className="flex snap-x snap-mandatory overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map(({ vehicle: v, image }) => (
          <Link key={v.id} to={`/xe/${v.id}`} className="relative w-full min-w-0 flex-none snap-center">
            <div className="relative w-full overflow-hidden bg-[#14243e] sm:h-[340px] lg:h-[380px]">
              {image ? (
                <img
                  src={image.url}
                  alt={v.model}
                  className="aspect-[16/9] w-full bg-[#14243e] object-contain sm:ml-auto sm:aspect-auto sm:h-full sm:w-[62%]"
                  loading={v.id === slides[0]?.vehicle.id ? "eager" : "lazy"}
                  decoding="async"
                />
              ) : (
                <div className="flex aspect-[16/9] w-full items-center justify-center text-sm text-slate-300 sm:aspect-auto sm:h-full">Chưa có ảnh</div>
              )}
              {/* Gradient + info */}
              <div className="min-h-[116px] px-3 pb-3 pt-2 text-white sm:absolute sm:inset-y-0 sm:left-0 sm:flex sm:min-h-0 sm:w-[55%] sm:flex-col sm:justify-center sm:bg-gradient-to-r sm:from-[#14243e] sm:via-[#14243e] sm:to-transparent sm:px-14 sm:py-8">
                <div className="mb-3 hidden text-xs font-semibold uppercase tracking-[0.2em] text-white/70 sm:block">Xe tại VT AUTO</div>
                <div className="truncate text-lg font-extrabold leading-tight text-white sm:whitespace-normal sm:text-4xl">{[v.brand, v.model].filter(Boolean).join(" ")}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/90 sm:mt-3 sm:text-sm">
                  {v.year != null && <span>· {v.year}</span>}
                  {fuelLabel(v.fuelType) && <span>· {fuelLabel(v.fuelType)}</span>}
                  {mileageLabel(v.mileage) && <span>· {mileageLabel(v.mileage)}</span>}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-lg font-extrabold text-white sm:mt-4 sm:block sm:text-3xl"><span>{formatKRW(v.sellPrice)}</span><span className="text-xs font-medium text-white/80 sm:hidden">Chi tiết ›</span></div>
                <span className="mt-5 hidden w-fit rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#14243e] sm:inline-block">Xem chi tiết ›</span>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Indicator: số lượng slide + dots */}
      {n > 1 && (
        <>
          <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-[#14243e]/80 px-2.5 py-1 text-xs font-semibold text-white">
            {idx + 1} / {n}
          </div>
          <button type="button" aria-label="Xe trước" onClick={() => goTo(idxRef.current - 1)} className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/20 p-2 text-white hover:bg-white/30 sm:block"><ChevronLeft size={20} /></button>
          <button type="button" aria-label="Xe tiếp theo" onClick={() => goTo(idxRef.current + 1)} className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-[#14243e]/60 p-2 text-white hover:bg-[#14243e] sm:block"><ChevronRight size={20} /></button>
          <button type="button" aria-label={paused ? "Chạy slideshow" : "Tạm dừng slideshow"} onClick={() => setPaused(p => !p)} className="absolute bottom-0 right-1 flex h-11 w-11 items-center justify-center rounded-full bg-[#14243e]/90 text-white sm:bottom-1 sm:right-3">{paused ? <Play size={14} /> : <Pause size={14} />}</button>
          <div className="absolute bottom-0 left-1/2 flex -translate-x-1/2 items-center sm:bottom-1">
            {slides.map((s, i) => (
              <button
                key={s.vehicle.id}
                type="button"
                aria-label={`Slide ${i + 1}`}
                onClick={() => goTo(i)}
                aria-current={i === idx ? "true" : undefined}
                className="flex h-10 w-6 items-center justify-center rounded-md sm:w-7"
              ><span className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-4 bg-white' : 'w-1.5 bg-white/50'}`} /></button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
