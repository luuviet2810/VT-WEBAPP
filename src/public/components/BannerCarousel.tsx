import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export interface BannerCarouselProps {
  images: string[]
  siteName?: string
}

const AUTOPLAY_INTERVAL_MS = 4000
const TRANSITION_MS = 420
const MAX_BANNER_SLIDES = 10

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return reduced
}

export default function BannerCarousel({ images, siteName }: BannerCarouselProps) {
  const slides = useMemo(
    () =>
      (Array.isArray(images) ? images : [])
        .map((src) => (typeof src === 'string' ? src.trim() : ''))
        .filter(Boolean)
        .slice(0, MAX_BANNER_SLIDES),
    [images],
  )
  const count = slides.length
  const isInteractive = count >= 2
  const reducedMotion = usePrefersReducedMotion()

  // Track layout for infinite loop: [lastClone, ...slides, firstClone]
  // Real slide `i` sits at trackIndex `i + 1`.
  const trackSlides = useMemo(() => {
    if (count < 2) return slides
    return [slides[count - 1], ...slides, slides[0]]
  }, [count, slides])

  const [trackIndex, setTrackIndex] = useState(isInteractive ? 1 : 0)
  const [isTransitionEnabled, setIsTransitionEnabled] = useState(true)
  const [dragOffsetPx, setDragOffsetPx] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  )

  const viewportRef = useRef<HTMLDivElement>(null)
  const trackIndexRef = useRef(trackIndex)
  trackIndexRef.current = trackIndex
  const isTransitionRef = useRef(isTransitionEnabled)
  isTransitionRef.current = isTransitionEnabled

  const normalizeBoundaryIfNeeded = useCallback(() => {
    if (!isInteractive) return
    const current = trackIndexRef.current
    if (current === 0) {
      setIsTransitionEnabled(false)
      setTrackIndex(count)
      trackIndexRef.current = count
    } else if (current === count + 1) {
      setIsTransitionEnabled(false)
      setTrackIndex(1)
      trackIndexRef.current = 1
    }
  }, [count, isInteractive])

  // Reset position cleanly if slide array changes length/contents
  useEffect(() => {
    setIsTransitionEnabled(false)
    setTrackIndex(isInteractive ? 1 : 0)
    setDragOffsetPx(0)
    setIsDragging(false)
  }, [isInteractive, count, slides.join('|')])

  // Auto-snap clone boundaries cleanly (immediate under reduced-motion, fallback timer if transitionend is skipped)
  useEffect(() => {
    if (!isInteractive || isDragging) return
    if (trackIndex !== 0 && trackIndex !== count + 1) return
    if (reducedMotion) {
      setIsTransitionEnabled(false)
      setTrackIndex(trackIndex === 0 ? count : 1)
      return
    }
    const fallback = window.setTimeout(() => {
      normalizeBoundaryIfNeeded()
    }, TRANSITION_MS + 80)
    return () => window.clearTimeout(fallback)
  }, [isInteractive, isDragging, trackIndex, count, reducedMotion, normalizeBoundaryIfNeeded])

  // Re-enable CSS transition after any instant clone wrap snap
  useEffect(() => {
    if (!isTransitionEnabled && !isDragging) {
      const raf = requestAnimationFrame(() => {
        setIsTransitionEnabled(true)
      })
      return () => cancelAnimationFrame(raf)
    }
  }, [isTransitionEnabled, isDragging])

  // Pause autoplay while document tab is hidden
  useEffect(() => {
    const onVisibility = () => setIsTabHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const activeRealIndex = useMemo(() => {
    if (count <= 1) return 0
    if (trackIndex === 0) return count - 1
    if (trackIndex === count + 1) return 0
    return Math.max(0, Math.min(count - 1, trackIndex - 1))
  }, [count, trackIndex])

  const goStep = useCallback(
    (delta: -1 | 1) => {
      if (!isInteractive) return
      if (reducedMotion) {
        const nextReal = (activeRealIndex + delta + count) % count
        setIsTransitionEnabled(false)
        setTrackIndex(nextReal + 1)
        return
      }
      let base = trackIndexRef.current
      if (base === 0 || base === count + 1) {
        base = base === 0 ? count : 1
        setIsTransitionEnabled(false)
        setTrackIndex(base)
        trackIndexRef.current = base
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setIsTransitionEnabled(true)
            setTrackIndex(base + delta)
          })
        })
        return
      }
      setIsTransitionEnabled(true)
      setTrackIndex(base + delta)
    },
    [activeRealIndex, count, isInteractive, reducedMotion],
  )

  const goToReal = useCallback(
    (realIdx: number) => {
      if (!isInteractive) return
      const clamped = Math.max(0, Math.min(count - 1, realIdx))
      setIsTransitionEnabled(true)
      setTrackIndex(clamped + 1)
    },
    [count, isInteractive],
  )

  // Auto-advance every 4 seconds (only for >= 2 slides, paused on drag/hover/reduced motion/hidden tab)
  useEffect(() => {
    if (!isInteractive || reducedMotion || isDragging || isHovered || isTabHidden) return
    const timer = window.setInterval(() => {
      goStep(1)
    }, AUTOPLAY_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isInteractive, reducedMotion, isDragging, isHovered, isTabHidden, trackIndex, goStep])

  // Non-passive mobile touch listeners so vertical page scrolling ALWAYS passes through cleanly
  // while horizontal swipes prevent horizontal rubberband and smoothly follow the finger.
  useEffect(() => {
    const el = viewportRef.current
    if (!el || !isInteractive) return

    let startX = 0
    let startY = 0
    let lastX = 0
    let gestureLock: 'horizontal' | 'vertical' | null = null
    let tracking = false

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        tracking = false
        return
      }
      normalizeBoundaryIfNeeded()
      const touch = e.touches[0]
      startX = touch.clientX
      startY = touch.clientY
      lastX = touch.clientX
      gestureLock = null
      tracking = true
    }

    const handleTouchMove = (e: TouchEvent) => {
      if (!tracking || e.touches.length !== 1) return
      const touch = e.touches[0]
      const dx = touch.clientX - startX
      const dy = touch.clientY - startY

      if (!gestureLock) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        if (Math.abs(dy) >= Math.abs(dx)) {
          gestureLock = 'vertical'
          return
        }
        gestureLock = 'horizontal'
        setIsDragging(true)
        setIsTransitionEnabled(false)
      }

      if (gestureLock === 'horizontal') {
        if (e.cancelable) e.preventDefault()
        lastX = touch.clientX
        setDragOffsetPx(dx)
      }
    }

    const finishTouch = () => {
      if (!tracking) return
      tracking = false
      if (gestureLock === 'horizontal') {
        const dx = lastX - startX
        const width = el.clientWidth || 320
        const threshold = Math.min(72, width * 0.16)
        setIsDragging(false)
        setDragOffsetPx(0)
        setIsTransitionEnabled(true)
        if (dx <= -threshold) {
          goStep(1)
        } else if (dx >= threshold) {
          goStep(-1)
        }
      }
      gestureLock = null
    }

    el.addEventListener('touchstart', handleTouchStart, { passive: true })
    el.addEventListener('touchmove', handleTouchMove, { passive: false })
    el.addEventListener('touchend', finishTouch, { passive: true })
    el.addEventListener('touchcancel', finishTouch, { passive: true })

    return () => {
      el.removeEventListener('touchstart', handleTouchStart)
      el.removeEventListener('touchmove', handleTouchMove)
      el.removeEventListener('touchend', finishTouch)
      el.removeEventListener('touchcancel', finishTouch)
    }
  }, [isInteractive, goStep, normalizeBoundaryIfNeeded])

  // Desktop mouse drag support (ignores clicks on nav buttons & pagination dots)
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isInteractive || e.button !== 0) return
    if ((e.target as HTMLElement).closest('button')) return
    normalizeBoundaryIfNeeded()
    const el = viewportRef.current
    const startX = e.clientX
    let currentDx = 0
    let dragging = false

    const onMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX
      if (!dragging && Math.abs(dx) < 6) return
      if (!dragging) {
        dragging = true
        setIsDragging(true)
        setIsTransitionEnabled(false)
      }
      currentDx = dx
      setDragOffsetPx(dx)
    }

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
      if (!dragging) return
      const width = el?.clientWidth || 640
      const threshold = Math.min(84, width * 0.14)
      setIsDragging(false)
      setDragOffsetPx(0)
      setIsTransitionEnabled(true)
      if (currentDx <= -threshold) {
        goStep(1)
      } else if (currentDx >= threshold) {
        goStep(-1)
      }
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
  }

  if (count === 0) return null

  const altPrefix = siteName?.trim() || 'VT AUTO'

  // Single static image (no loop, no arrows, no dots)
  if (count === 1) {
    return (
      <section
        aria-label={`Banner ${altPrefix}`}
        data-testid="homepage-banner"
        data-banner-mode="static"
        className="w-full"
      >
        <div className="relative aspect-[3/1] w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100 shadow-xs">
          <img
            src={slides[0]}
            alt={`Banner ${altPrefix}`}
            className="block h-full w-full select-none object-cover"
            loading="eager"
            decoding="async"
            draggable={false}
          />
        </div>
      </section>
    )
  }

  const transitionCss =
    !isDragging && isTransitionEnabled && !reducedMotion
      ? `transform ${TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
      : 'none'

  return (
    <section
      aria-roledescription="carousel"
      aria-label={`Banner ${altPrefix}`}
      data-testid="homepage-banner"
      data-banner-mode="carousel"
      tabIndex={0}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setIsHovered(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setIsHovered(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          goStep(-1)
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          goStep(1)
        }
      }}
      className="group relative w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
    >
      <div
        ref={viewportRef}
        data-testid="banner-viewport"
        onMouseDown={handleMouseDown}
        style={{ touchAction: 'pan-y' }}
        className="relative aspect-[3/1] w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100 shadow-xs"
      >
        <div
          data-testid="banner-track"
          data-active-index={activeRealIndex}
          onTransitionEnd={(e) => {
            if (e.target !== e.currentTarget || e.propertyName !== 'transform') return
            normalizeBoundaryIfNeeded()
          }}
          style={{
            transform: `translate3d(calc(-${trackIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
            transition: transitionCss,
            willChange: 'transform',
          }}
          className="flex h-full w-full"
        >
          {trackSlides.map((src, idx) => {
            const logicalIdx =
              idx === 0 ? count - 1 : idx === count + 1 ? 0 : idx - 1
            return (
              <div
                key={`${idx}-${src}`}
                className="h-full w-full shrink-0 grow-0 basis-full"
                aria-hidden={idx === 0 || idx === count + 1 ? true : idx - 1 !== activeRealIndex}
              >
                <img
                  src={src}
                  alt={`Banner ${logicalIdx + 1} — ${altPrefix}`}
                  className="block h-full w-full select-none object-cover"
                  loading="eager"
                  decoding="async"
                  draggable={false}
                />
              </div>
            )
          })}
        </div>

        {/* Navigation buttons */}
        <button
          type="button"
          onClick={() => goStep(-1)}
          aria-label="Banner trước"
          data-testid="banner-prev"
          className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/45 text-white backdrop-blur-xs transition hover:bg-slate-900/70 focus-visible:outline-2 focus-visible:outline-white sm:left-3 sm:h-9 sm:w-9"
        >
          <ChevronLeft size={18} />
        </button>
        <button
          type="button"
          onClick={() => goStep(1)}
          aria-label="Banner tiếp theo"
          data-testid="banner-next"
          className="absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/45 text-white backdrop-blur-xs transition hover:bg-slate-900/70 focus-visible:outline-2 focus-visible:outline-white sm:right-3 sm:h-9 sm:w-9"
        >
          <ChevronRight size={18} />
        </button>

        {/* Pagination dots */}
        <div
          className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-slate-900/35 px-2.5 py-1 backdrop-blur-xs sm:bottom-3"
          role="tablist"
          aria-label="Chọn banner"
        >
          {slides.map((_, idx) => {
            const isActive = idx === activeRealIndex
            return (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Banner ${idx + 1} / ${count}`}
                data-testid={`banner-dot-${idx}`}
                onClick={() => goToReal(idx)}
                className={`h-2 rounded-full transition-all focus-visible:outline-2 focus-visible:outline-white ${
                  isActive ? 'w-5 bg-white' : 'w-2 bg-white/55 hover:bg-white/85'
                }`}
              />
            )
          })}
        </div>
      </div>
    </section>
  )
}
