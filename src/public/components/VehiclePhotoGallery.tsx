import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Image as ImageIcon, LayoutGrid, X } from 'lucide-react'
import type { PublicVehicleImage } from '../publicApi'
import {
  buildLoopSlides,
  normalizeEdgeCloneIfResting,
  teleportTrackTo,
  toRealIndex,
  toTrackIndex,
} from './carouselLoop'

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
  compact = false,
}: {
  src: string
  alt: string
  className: string
  loading?: 'eager' | 'lazy'
  compact?: boolean
}) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  if (failed || !src) {
    if (compact) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
          <ImageIcon size={18} />
        </div>
      )
    }
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-100 text-slate-400">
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
      onDragStart={(e) => e.preventDefault()}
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
  const [isMouseDragging, setIsMouseDragging] = useState(false)
  const [isSnapping, setIsSnapping] = useState(false)

  const trackRef = useRef<HTMLDivElement>(null)
  const thumbTrackRef = useRef<HTMLDivElement>(null)
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([])
  const savedScrollRef = useRef<number>(0)
  const programmaticScrollRef = useRef(false)
  const snapCleanupRef = useRef<(() => void) | null>(null)
  const touchSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clickResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isTouchDraggingRef = useRef(false)
  const indexFromTrackRef = useRef<number | null>(null)
  const pendingTrackTargetRef = useRef<number | null>(null)
  const lastClientWidthRef = useRef<number>(0)
  const preloadedUrlsRef = useRef<Set<string>>(new Set())
  const safeIndexRef = useRef(0)
  const mouseDragRef = useRef<{
    startX: number
    startY: number
    startScrollLeft: number
    startTrackIndex: number
    lastX: number
    startTime: number
    moved: boolean
  } | null>(null)
  const suppressClickRef = useRef(false)

  const safeIndex = images.length > 0 ? Math.min(Math.max(activeIndex, 0), images.length - 1) : 0
  safeIndexRef.current = safeIndex
  const isLoop = images.length > 1
  const slides = useMemo(() => buildLoopSlides(images), [images])

  function clearSnapCleanup() {
    if (snapCleanupRef.current) {
      snapCleanupRef.current()
      snapCleanupRef.current = null
    }
  }

  function clearTouchSettleTimer() {
    if (touchSettleTimerRef.current) {
      clearTimeout(touchSettleTimerRef.current)
      touchSettleTimerRef.current = null
    }
  }

  function settleCloneAfterSnap(el: HTMLDivElement, arrivedTrack: number) {
    if (!isLoop || el.clientWidth <= 0) return
    if (arrivedTrack <= 0) {
      teleportTrackTo(el, images.length)
    } else if (arrivedTrack >= images.length + 1) {
      teleportTrackTo(el, 1)
    }
  }

  function scheduleTouchSettleReset() {
    clearTouchSettleTimer()
    if (!isLoop) return
    touchSettleTimerRef.current = setTimeout(() => {
      touchSettleTimerRef.current = null
      const el = trackRef.current
      if (
        !el ||
        el.clientWidth <= 0 ||
        isTouchDraggingRef.current ||
        mouseDragRef.current ||
        programmaticScrollRef.current
      ) {
        return
      }
      const trackIdx = Math.round(el.scrollLeft / el.clientWidth)
      if ((trackIdx <= 0 && el.scrollLeft <= 2) || (trackIdx >= images.length + 1 && el.scrollLeft >= (images.length + 1) * el.clientWidth - 2)) {
        programmaticScrollRef.current = true
        settleCloneAfterSnap(el, trackIdx)
        requestAnimationFrame(() => {
          programmaticScrollRef.current = false
        })
      }
    }, 140)
  }

  function scrollTrackTo(targetTrack: number, behavior: ScrollBehavior = 'smooth') {
    const el = trackRef.current
    if (!el || images.length === 0 || el.clientWidth <= 0) return
    const maxTrack = isLoop ? images.length + 1 : 0
    const clampedTrack = Math.min(Math.max(targetTrack, 0), maxTrack)
    const targetLeft = clampedTrack * el.clientWidth

    clearSnapCleanup()
    clearTouchSettleTimer()

    if (behavior === 'smooth' && Math.abs(el.scrollLeft - targetLeft) > 2) {
      pendingTrackTargetRef.current = clampedTrack
      programmaticScrollRef.current = true
      setIsSnapping(true)

      let finished = false
      let timerId: ReturnType<typeof setTimeout> | null = null

      const finalize = () => {
        if (finished) return
        finished = true
        cleanup()
        snapCleanupRef.current = null
        pendingTrackTargetRef.current = null

        const node = trackRef.current
        if (node && node.clientWidth > 0) {
          node.scrollLeft = clampedTrack * node.clientWidth
          settleCloneAfterSnap(node, clampedTrack)
        }
        setIsSnapping(false)
        requestAnimationFrame(() => {
          programmaticScrollRef.current = false
        })
      }

      const onScrollEnd = () => {
        const node = trackRef.current
        if (!node || node.clientWidth <= 0) return
        if (Math.abs(node.scrollLeft - clampedTrack * node.clientWidth) <= 4) {
          finalize()
        }
      }

      const cleanup = () => {
        if (timerId !== null) {
          clearTimeout(timerId)
          timerId = null
        }
        el.removeEventListener('scrollend', onScrollEnd)
      }

      snapCleanupRef.current = cleanup
      el.addEventListener('scrollend', onScrollEnd)
      el.scrollTo({ left: targetLeft, behavior: 'smooth' })
      timerId = setTimeout(finalize, 380)
    } else {
      pendingTrackTargetRef.current = null
      programmaticScrollRef.current = true
      teleportTrackTo(el, clampedTrack)
      settleCloneAfterSnap(el, clampedTrack)
      setIsSnapping(false)
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false
      })
    }
  }

  useEffect(() => {
    return () => {
      clearSnapCleanup()
      clearTouchSettleTimer()
      if (clickResetTimerRef.current) {
        clearTimeout(clickResetTimerRef.current)
        clickResetTimerRef.current = null
      }
    }
  }, [])

  // Position initial track onto real slide 1 (track index 1 when looping) before first paint
  useLayoutEffect(() => {
    const el = trackRef.current
    if (!el || images.length === 0 || el.clientWidth <= 0) return
    const targetTrack = toTrackIndex(safeIndexRef.current, images.length)
    programmaticScrollRef.current = true
    teleportTrackTo(el, targetTrack)
    lastClientWidthRef.current = el.clientWidth
    requestAnimationFrame(() => {
      programmaticScrollRef.current = false
    })
  }, [images.length])

  // Sync horizontal track position only when activeIndex changes externally (e.g. from Lightbox)
  useEffect(() => {
    if (images.length === 0) return
    if (indexFromTrackRef.current === safeIndex) {
      indexFromTrackRef.current = null
      return
    }
    if (mouseDragRef.current || isTouchDraggingRef.current) return

    const el = trackRef.current
    if (!el || el.clientWidth <= 0) return
    const curReal = toRealIndex(Math.round(el.scrollLeft / el.clientWidth), images.length)
    if (curReal === safeIndex) return
    const targetTrack = toTrackIndex(safeIndex, images.length)
    scrollTrackTo(targetTrack, 'smooth')
  }, [safeIndex, images.length])

  // Keep slide alignment exact on viewport resize & mobile orientation changes
  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    lastClientWidthRef.current = el.clientWidth

    function syncOnResize() {
      const node = trackRef.current
      if (!node || node.clientWidth <= 0) return
      lastClientWidthRef.current = node.clientWidth
      programmaticScrollRef.current = true
      teleportTrackTo(node, toTrackIndex(safeIndexRef.current, images.length))
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false
      })
    }

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncOnResize) : null
    observer?.observe(el)
    window.addEventListener('resize', syncOnResize)
    window.addEventListener('orientationchange', syncOnResize)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', syncOnResize)
      window.removeEventListener('orientationchange', syncOnResize)
    }
  }, [images.length])

  // Auto-scroll active thumbnail inside its own strip (never scrolls outer page on WebKit/Safari)
  useEffect(() => {
    const container = thumbTrackRef.current
    const btn = thumbRefs.current[safeIndex]
    if (container && btn) {
      const targetLeft = btn.offsetLeft - container.clientWidth / 2 + btn.clientWidth / 2
      container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' })
    }
  }, [safeIndex])

  // Preload adjacent high-res images once per URL (handles wrap-around first/last too)
  useEffect(() => {
    if (images.length <= 1) return
    const prevIdx = (safeIndex - 1 + images.length) % images.length
    const nextIdx = (safeIndex + 1) % images.length
    for (const i of [prevIdx, nextIdx]) {
      const url = images[i].url
      if (url && !preloadedUrlsRef.current.has(url)) {
        preloadedUrlsRef.current.add(url)
        const preloadImg = new Image()
        preloadImg.src = url
      }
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

  function goToReal(index: number) {
    if (images.length === 0) return
    const nextReal = ((index % images.length) + images.length) % images.length
    const el = trackRef.current
    if (el && isLoop) {
      programmaticScrollRef.current = true
      normalizeEdgeCloneIfResting(el, images.length)
    }
    indexFromTrackRef.current = nextReal
    scrollTrackTo(toTrackIndex(nextReal, images.length), 'smooth')
    if (nextReal !== safeIndex) {
      onIndexChange(nextReal)
    }
  }

  function goByStep(delta: -1 | 1) {
    if (images.length <= 1) return
    const el = trackRef.current
    if (!el || el.clientWidth <= 0) return

    let baseTrack =
      pendingTrackTargetRef.current !== null
        ? pendingTrackTargetRef.current
        : Math.round(el.scrollLeft / el.clientWidth)

    if (baseTrack <= 0) {
      programmaticScrollRef.current = true
      teleportTrackTo(el, images.length)
      baseTrack = images.length
    } else if (baseTrack >= images.length + 1) {
      programmaticScrollRef.current = true
      teleportTrackTo(el, 1)
      baseTrack = 1
    }

    const nextTrack = Math.min(Math.max(baseTrack + delta, 0), images.length + 1)
    const nextReal = toRealIndex(nextTrack, images.length)
    indexFromTrackRef.current = nextReal
    scrollTrackTo(nextTrack, 'smooth')
    if (nextReal !== safeIndexRef.current) {
      onIndexChange(nextReal)
    }
  }

  function handleTrackScroll(e: React.UIEvent<HTMLDivElement>) {
    if (programmaticScrollRef.current) return
    if (mouseDragRef.current) return
    const el = e.currentTarget
    if (el.clientWidth <= 0) return
    if (lastClientWidthRef.current > 0 && el.clientWidth !== lastClientWidthRef.current) return

    const trackIdx = Math.round(el.scrollLeft / el.clientWidth)
    const nextReal = toRealIndex(trackIdx, images.length)
    if (nextReal !== safeIndex) {
      indexFromTrackRef.current = nextReal
      onIndexChange(nextReal)
    }
    if (!isTouchDraggingRef.current) {
      scheduleTouchSettleReset()
    }
  }

  // Global window listeners for desktop mouse drag so dragging outside track bounds still works smoothly
  useEffect(() => {
    if (!isMouseDragging) return

    function onWindowMouseMove(e: MouseEvent) {
      const drag = mouseDragRef.current
      const el = trackRef.current
      if (!drag || !el) return
      drag.lastX = e.clientX
      const dx = e.clientX - drag.startX
      const dy = e.clientY - drag.startY
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        drag.moved = true
        suppressClickRef.current = true
      }
      el.scrollLeft = drag.startScrollLeft - dx
    }

    function onWindowMouseUp(e: MouseEvent) {
      const drag = mouseDragRef.current
      const el = trackRef.current
      mouseDragRef.current = null
      setIsMouseDragging(false)

      if (!drag || !el || !drag.moved || el.clientWidth <= 0) return

      const endX = Number.isFinite(e.clientX) ? e.clientX : drag.lastX
      const dx = endX - drag.startX
      const elapsed = Math.max(Date.now() - drag.startTime, 1)
      const velocity = Math.abs(dx) / elapsed
      const width = el.clientWidth
      const maxTrack = images.length > 1 ? images.length + 1 : 0

      let targetTrack = Math.round(el.scrollLeft / width)
      if (velocity > 0.35 && Math.abs(dx) > 25) {
        targetTrack = dx < 0 ? drag.startTrackIndex + 1 : drag.startTrackIndex - 1
      }
      targetTrack = Math.min(Math.max(targetTrack, 0), maxTrack)
      const targetReal = toRealIndex(targetTrack, images.length)

      indexFromTrackRef.current = targetReal
      scrollTrackTo(targetTrack, 'smooth')
      if (targetReal !== safeIndexRef.current) {
        onIndexChange(targetReal)
      }

      if (clickResetTimerRef.current) clearTimeout(clickResetTimerRef.current)
      clickResetTimerRef.current = setTimeout(() => {
        suppressClickRef.current = false
        clickResetTimerRef.current = null
      }, 80)
    }

    window.addEventListener('mousemove', onWindowMouseMove)
    window.addEventListener('mouseup', onWindowMouseUp)
    window.addEventListener('blur', onWindowMouseUp as EventListener)
    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove)
      window.removeEventListener('mouseup', onWindowMouseUp)
      window.removeEventListener('blur', onWindowMouseUp as EventListener)
    }
  }, [isMouseDragging, images.length, onIndexChange])

  function handleMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (e.button !== 0 || images.length <= 1) return
    const el = trackRef.current
    if (!el || el.clientWidth <= 0) return
    const wasSnapping = programmaticScrollRef.current
    const pendingTarget = pendingTrackTargetRef.current
    clearSnapCleanup()
    clearTouchSettleTimer()
    pendingTrackTargetRef.current = null
    programmaticScrollRef.current = false
    setIsSnapping(false)

    // Normalize silently if resting on a boundary clone before starting drag
    normalizeEdgeCloneIfResting(el, images.length)
    // Cancel any active smooth scroll immediately so drag follows cursor 1:1
    el.scrollLeft = el.scrollLeft

    const resolvedStartTrack =
      wasSnapping && pendingTarget !== null
        ? pendingTarget <= 0
          ? images.length
          : pendingTarget >= images.length + 1
            ? 1
            : pendingTarget
        : Math.round(el.scrollLeft / el.clientWidth)

    mouseDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: el.scrollLeft,
      startTrackIndex: resolvedStartTrack,
      lastX: e.clientX,
      startTime: Date.now(),
      moved: false,
    }
    suppressClickRef.current = false
    setIsMouseDragging(true)
  }

  function handleTouchStart() {
    clearSnapCleanup()
    clearTouchSettleTimer()
    pendingTrackTargetRef.current = null
    setIsSnapping(false)
    const el = trackRef.current
    if (el && isLoop) {
      programmaticScrollRef.current = true
      normalizeEdgeCloneIfResting(el, images.length)
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false
      })
    } else {
      programmaticScrollRef.current = false
    }
    isTouchDraggingRef.current = true
  }

  function handleTouchEnd() {
    isTouchDraggingRef.current = false
    scheduleTouchSettleReset()
  }

  if (images.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center bg-slate-50 text-slate-300">
        <ImageIcon size={40} />
      </div>
    )
  }

  return (
    <div>
      {/* ===== MAIN HERO CAROUSEL (horizontal track, 100% slide width, native scroll-snap + mouse drag) ===== */}
      <div className="relative overflow-hidden bg-slate-50 select-none">
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          style={{ touchAction: 'pan-x pan-y' }}
          className={`flex w-full gap-0 overflow-x-auto overflow-y-hidden [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            isMouseDragging
              ? 'cursor-grabbing snap-none'
              : isSnapping
                ? 'cursor-grab snap-none'
                : 'cursor-grab snap-x snap-mandatory'
          }`}
        >
          {slides.map((slide) => {
            const dist = Math.min(
              Math.abs(slide.realIndex - safeIndex),
              images.length - Math.abs(slide.realIndex - safeIndex)
            )
            return (
              <div
                key={slide.key}
                data-gallery-slide={slide.cloneKind ? undefined : slide.realIndex}
                data-gallery-clone={slide.cloneKind}
                aria-hidden={slide.cloneKind ? true : undefined}
                className="flex h-[52vh] max-h-[480px] min-h-[260px] w-full min-w-full shrink-0 grow-0 basis-full snap-center snap-always items-center justify-center"
              >
                <button
                  type="button"
                  tabIndex={slide.cloneKind ? -1 : undefined}
                  onClick={() => {
                    if (suppressClickRef.current) return
                    onOpenLightbox(slide.realIndex)
                  }}
                  aria-label={`Xem ảnh ${slide.realIndex + 1} toàn màn hình`}
                  className="m-0 flex h-full w-full min-w-0 items-center justify-center border-0 bg-transparent p-0 focus:outline-none"
                >
                  <ImageWithFallback
                    src={slide.img.url}
                    alt={`${vehicleModel} — ảnh ${slide.realIndex + 1}`}
                    className="pointer-events-none h-full w-full select-none object-contain object-center"
                    loading={slide.cloneKind || dist <= 2 ? 'eager' : 'lazy'}
                  />
                </button>
              </div>
            )
          })}
        </div>

        {/* Prev / Next arrows (always active in infinite loop when >= 2 images) */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                goByStep(-1)
              }}
              aria-label="Ảnh trước"
              className="absolute left-2.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow-sm backdrop-blur transition hover:bg-white"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                goByStep(1)
              }}
              aria-label="Ảnh tiếp theo"
              className="absolute right-2.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow-sm backdrop-blur transition hover:bg-white"
            >
              <ChevronRight size={20} />
            </button>
          </>
        )}

        {/* Counter badge */}
        <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
          {safeIndex + 1} / {images.length}
        </div>
      </div>

      {/* ===== HORIZONTAL THUMBNAIL STRIP + "XEM TẤT CẢ" ===== */}
      {images.length > 1 && (
        <div className="border-b border-slate-100 bg-white px-3 pb-3 pt-2.5">
          <div
            ref={thumbTrackRef}
            className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {images.map((img, i) => {
              const isActive = i === safeIndex
              return (
                <button
                  key={img.id}
                  ref={(el) => { thumbRefs.current[i] = el }}
                  type="button"
                  onClick={() => goToReal(i)}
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
                    compact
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
