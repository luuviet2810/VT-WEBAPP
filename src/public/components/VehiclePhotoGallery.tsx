import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Image as ImageIcon, LayoutGrid, X } from 'lucide-react'
import type { PublicVehicleImage } from '../publicApi'

interface Props {
  images: PublicVehicleImage[]
  vehicleModel: string
  activeIndex: number
  onIndexChange: (index: number) => void
  onOpenLightbox: (index: number) => void
}

function ImageWithFallback({
  src,
  alt,
  className,
  loading = 'eager',
}: {
  src: string
  alt: string
  className: string
  loading?: 'eager' | 'lazy'
}) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  if (failed || !src) {
    return (
      <div className="flex h-full min-h-[160px] w-full flex-col items-center justify-center gap-1.5 bg-slate-100 text-slate-400">
        <ImageIcon size={28} />
        <span className="text-[11px]">Không tải được ảnh</span>
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
    />
  )
}

export default function VehiclePhotoGallery({
  images,
  vehicleModel,
  activeIndex,
  onIndexChange,
  onOpenLightbox,
}: Props) {
  const [allPhotosOpen, setAllPhotosOpen] = useState(false)
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([])
  const dragStartRef = useRef<{ x: number; y: number; time: number } | null>(null)
  const [dragOffsetX, setDragOffsetX] = useState(0)
  const didDragRef = useRef(false)
  const savedScrollRef = useRef<number>(0)

  const safeIndex = images.length > 0 ? Math.min(Math.max(activeIndex, 0), images.length - 1) : 0

  // Auto-scroll active thumbnail into view smoothly
  useEffect(() => {
    const btn = thumbRefs.current[safeIndex]
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }, [safeIndex])

  // Preload adjacent high-res images (no API/presign calls)
  useEffect(() => {
    if (images.length <= 1) return
    const preloadIndices = [safeIndex - 1, safeIndex + 1].filter(
      (i) => i >= 0 && i < images.length
    )
    for (const i of preloadIndices) {
      const preloadImg = new Image()
      preloadImg.src = images[i].url
    }
  }, [safeIndex, images])

  // Lock body scroll & restore scroll position for "Xem tất cả" grid modal
  useEffect(() => {
    if (!allPhotosOpen) return
    savedScrollRef.current = window.scrollY
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAllPhotosOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
      window.scrollTo(0, savedScrollRef.current)
    }
  }, [allPhotosOpen])

  function goTo(index: number) {
    if (images.length === 0) return
    const next = Math.min(Math.max(index, 0), images.length - 1)
    onIndexChange(next)
  }

  // Pointer drag / touch swipe handlers (works on mobile touch + desktop mouse)
  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (images.length <= 1) return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    dragStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() }
    didDragRef.current = false
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current) return
    const dx = e.clientX - dragStartRef.current.x
    const dy = e.clientY - dragStartRef.current.y
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
      didDragRef.current = true
      setDragOffsetX(dx)
    }
  }

  function handlePointerEnd() {
    if (!dragStartRef.current) return
    const dx = dragOffsetX
    const elapsed = Date.now() - dragStartRef.current.time
    dragStartRef.current = null
    setDragOffsetX(0)

    const threshold = elapsed < 250 ? 28 : 55
    if (dx <= -threshold && safeIndex < images.length - 1) {
      goTo(safeIndex + 1)
    } else if (dx >= threshold && safeIndex > 0) {
      goTo(safeIndex - 1)
    }
  }

  if (images.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center bg-slate-50 text-slate-300">
        <ImageIcon size={40} />
      </div>
    )
  }

  const currentImg = images[safeIndex]

  return (
    <div>
      {/* ===== MAIN HERO GALLERY STAGE ===== */}
      <div
        className="relative overflow-hidden bg-slate-50 select-none touch-pan-y"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        <button
          type="button"
          onClick={() => {
            if (didDragRef.current) {
              didDragRef.current = false
              return
            }
            onOpenLightbox(safeIndex)
          }}
          aria-label={`Xem ảnh ${safeIndex + 1} toàn màn hình`}
          className="flex h-[52vh] max-h-[480px] min-h-[260px] w-full cursor-zoom-in items-center justify-center focus:outline-none"
          style={{
            transform: dragOffsetX ? `translateX(${dragOffsetX * 0.35}px)` : undefined,
            transition: dragOffsetX ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <ImageWithFallback
            src={currentImg.url}
            alt={`${vehicleModel} — ảnh ${safeIndex + 1}`}
            className="h-full w-full object-contain"
            loading="eager"
          />
        </button>

        {/* Prev / Next arrows */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                goTo(safeIndex - 1)
              }}
              disabled={safeIndex === 0}
              aria-label="Ảnh trước"
              className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow-sm backdrop-blur transition hover:bg-white disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                goTo(safeIndex + 1)
              }}
              disabled={safeIndex === images.length - 1}
              aria-label="Ảnh tiếp theo"
              className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow-sm backdrop-blur transition hover:bg-white disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronRight size={20} />
            </button>
          </>
        )}

        {/* Counter badge */}
        <div className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
          {safeIndex + 1} / {images.length}
        </div>
      </div>

      {/* ===== HORIZONTAL THUMBNAIL STRIP + "XEM TẤT CẢ" ===== */}
      {images.length > 1 && (
        <div className="border-b border-slate-100 bg-white px-3 pb-3 pt-2.5">
          <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {images.map((img, i) => {
              const isActive = i === safeIndex
              return (
                <button
                  key={img.id}
                  ref={(el) => { thumbRefs.current[i] = el }}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Chọn ảnh ${i + 1}`}
                  aria-current={isActive ? 'true' : undefined}
                  className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 bg-slate-100 transition-all ${
                    isActive
                      ? 'border-brand-600 ring-2 ring-brand-600/25'
                      : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                >
                  <ImageWithFallback
                    src={img.thumbnail || img.url}
                    alt={`${vehicleModel} thumbnail ${i + 1}`}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => setAllPhotosOpen(true)}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.99]"
          >
            <LayoutGrid size={14} />
            Xem tất cả {images.length} ảnh
          </button>
        </div>
      )}

      {/* ===== ALL PHOTOS GRID MODAL ===== */}
      {allPhotosOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white"
          role="dialog"
          aria-modal="true"
          aria-label={`Tất cả ${images.length} ảnh`}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Hình ảnh xe ({images.length})</h2>
              <p className="text-xs text-slate-500">{vehicleModel}</p>
            </div>
            <button
              type="button"
              onClick={() => setAllPhotosOpen(false)}
              aria-label="Đóng danh sách ảnh"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <X size={18} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 sm:p-4">
            <div className="mx-auto grid max-w-4xl grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => {
                    setAllPhotosOpen(false)
                    onIndexChange(i)
                    onOpenLightbox(i)
                  }}
                  aria-label={`Mở ảnh ${i + 1} toàn màn hình`}
                  className={`group relative aspect-[4/3] overflow-hidden rounded-xl border bg-slate-100 text-left transition hover:opacity-95 ${
                    i === safeIndex ? 'border-brand-600 ring-2 ring-brand-600/30' : 'border-slate-200'
                  }`}
                >
                  <ImageWithFallback
                    src={img.thumbnail || img.url}
                    alt={`${vehicleModel} — ảnh ${i + 1}`}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    loading="lazy"
                  />
                  <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {i + 1}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
