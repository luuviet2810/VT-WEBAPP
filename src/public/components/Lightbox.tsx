import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Image as ImageIcon, X } from 'lucide-react'
import type { PublicVehicleImage } from '../publicApi'
import {
  buildLoopSlides,
  normalizeEdgeCloneIfResting,
  teleportTrackTo,
  toRealIndex,
  toTrackIndex,
} from './carouselLoop'

/**
 * Fullscreen Lightbox:
 * - Horizontal track with native CSS scroll-snap + desktop mouse drag at 1x
 * - Pinch-to-zoom (2 fingers) & double-tap/double-click zoom (1x - 4x)
 * - Pan when zoomed (1x - 4x); horizontal track scrolling locked while zoomed so gestures never conflict
 * - Arrow buttons & keyboard navigation (ArrowLeft / ArrowRight / Escape)
 * - Preloads adjacent high-res images & restores page scroll position on close
 */
export default function Lightbox({
  images,
  index,
  onClose,
  onIndexChange,
}: {
  images: PublicVehicleImage[]
  index: number
  onClose: () => void
  onIndexChange: (i: number) => void
}) {
  const [current, setCurrent] = useState(index)
  const [scale, setScale] = useState(1)
  const [translate, setTranslate] = useState({ x: 0, y: 0 })
  const [isMouseDragging, setIsMouseDragging] = useState(false)
  const [isSnapping, setIsSnapping] = useState(false)
  const [failedMap, setFailedMap] = useState<Record<string, boolean>>({})

  const trackRef = useRef<HTMLDivElement>(null)
  const savedScrollY = useRef(0)
  const programmaticScrollRef = useRef(false)
  const snapCleanupRef = useRef<(() => void) | null>(null)
  const touchSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isTouchDraggingRef = useRef(false)
  const pendingTrackTargetRef = useRef<number | null>(null)
  const lastTapRef = useRef<number>(0)
  const pinchStartDistRef = useRef<number | null>(null)
  const pinchStartScaleRef = useRef<number>(1)
  const panStartRef = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null)
  const lastClientWidthRef = useRef<number>(0)
  const preloadedUrlsRef = useRef<Set<string>>(new Set())
  const currentRef = useRef(index)
  const scaleRef = useRef(1)
  const translateRef = useRef({ x: 0, y: 0 })
  const onCloseRef = useRef(onClose)
  const goByStepRef = useRef<(delta: -1 | 1) => void>(() => {})
  const mouseDragRef = useRef<{
    startX: number
    startY: number
    startScrollLeft: number
    startTrackIndex: number
    lastX: number
    tx: number
    ty: number
    startTime: number
    moved: boolean
  } | null>(null)

  currentRef.current = current
  scaleRef.current = scale
  translateRef.current = translate
  onCloseRef.current = onClose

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
    if (!isLoop || scaleRef.current > 1) return
    touchSettleTimerRef.current = setTimeout(() => {
      touchSettleTimerRef.current = null
      const el = trackRef.current
      if (
        !el ||
        el.clientWidth <= 0 ||
        scaleRef.current > 1 ||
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

  useEffect(() => {
    return () => {
      clearSnapCleanup()
      clearTouchSettleTimer()
    }
  }, [])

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

  // Jump to initial slide immediately before first paint (trackIndex = index + 1 when looping)
  useLayoutEffect(() => {
    setCurrent(index)
    setScale(1)
    setTranslate({ x: 0, y: 0 })
    const el = trackRef.current
    if (el && el.clientWidth > 0) {
      programmaticScrollRef.current = true
      teleportTrackTo(el, toTrackIndex(index, images.length))
      lastClientWidthRef.current = el.clientWidth
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false
      })
    }
  }, [index, images.length])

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
      teleportTrackTo(node, toTrackIndex(currentRef.current, images.length))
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

  // Lock body scroll & restore exact scrollY on close
  useEffect(() => {
    savedScrollY.current = window.scrollY
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
      window.scrollTo(0, savedScrollY.current)
    }
  }, [])

  // Preload adjacent high-res images once per URL (handles wrap-around first/last too)
  useEffect(() => {
    if (images.length <= 1) return
    const prevIdx = (current - 1 + images.length) % images.length
    const nextIdx = (current + 1) % images.length
    for (const i of [prevIdx, nextIdx]) {
      const url = images[i].url
      if (url && !preloadedUrlsRef.current.has(url)) {
        preloadedUrlsRef.current.add(url)
        const img = new Image()
        img.src = url
      }
    }
  }, [current, images])

  function goByStep(delta: -1 | 1) {
    if (images.length <= 1) return
    const el = trackRef.current
    if (!el || el.clientWidth <= 0) return

    setScale(1)
    setTranslate({ x: 0, y: 0 })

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
    scrollTrackTo(nextTrack, 'smooth')
    if (nextReal !== currentRef.current) {
      setCurrent(nextReal)
      onIndexChange(nextReal)
    }
  }
  goByStepRef.current = goByStep

  // Keyboard navigation (ArrowLeft, ArrowRight, Escape)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCloseRef.current()
      else if (e.key === 'ArrowLeft') goByStepRef.current(-1)
      else if (e.key === 'ArrowRight') goByStepRef.current(1)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  function clampTranslate(tx: number, ty: number, nextScale: number) {
    const el = trackRef.current
    if (!el || nextScale <= 1) return { x: 0, y: 0 }
    const maxX = ((nextScale - 1) * el.clientWidth) / 2
    const maxY = ((nextScale - 1) * el.clientHeight) / 2
    return {
      x: Math.min(Math.max(tx, -maxX), maxX),
      y: Math.min(Math.max(ty, -maxY), maxY),
    }
  }

  function toggleZoom() {
    const el = trackRef.current
    if (el && isLoop) {
      programmaticScrollRef.current = true
      normalizeEdgeCloneIfResting(el, images.length)
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false
      })
    }
    if (scale > 1) {
      setScale(1)
      setTranslate({ x: 0, y: 0 })
    } else {
      setScale(2.5)
      setTranslate({ x: 0, y: 0 })
    }
  }

  function getTouchDistance(touches: React.TouchList) {
    const dx = touches[0].clientX - touches[1].clientX
    const dy = touches[0].clientY - touches[1].clientY
    return Math.hypot(dx, dy)
  }

  function handleTrackScroll(e: React.UIEvent<HTMLDivElement>) {
    if (programmaticScrollRef.current || scaleRef.current > 1 || mouseDragRef.current) return
    const el = e.currentTarget
    if (el.clientWidth <= 0) return
    if (lastClientWidthRef.current > 0 && el.clientWidth !== lastClientWidthRef.current) return

    const trackIdx = Math.round(el.scrollLeft / el.clientWidth)
    const nextReal = toRealIndex(trackIdx, images.length)
    if (nextReal !== currentRef.current) {
      setCurrent(nextReal)
      onIndexChange(nextReal)
    }
    if (!isTouchDraggingRef.current) {
      scheduleTouchSettleReset()
    }
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    clearSnapCleanup()
    clearTouchSettleTimer()
    pendingTrackTargetRef.current = null
    setIsSnapping(false)

    const el = trackRef.current
    if (el && isLoop && scaleRef.current === 1) {
      programmaticScrollRef.current = true
      normalizeEdgeCloneIfResting(el, images.length)
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false
      })
    } else {
      programmaticScrollRef.current = false
    }

    if (e.touches.length === 2) {
      isTouchDraggingRef.current = false
      panStartRef.current = null
      pinchStartDistRef.current = getTouchDistance(e.touches)
      pinchStartScaleRef.current = scaleRef.current
      if (el) {
        teleportTrackTo(el, toTrackIndex(currentRef.current, images.length))
      }
      return
    }

    if (e.touches.length === 1) {
      isTouchDraggingRef.current = true
      const now = Date.now()
      if (now - lastTapRef.current < 280) {
        lastTapRef.current = 0
        toggleZoom()
        return
      }
      lastTapRef.current = now

      if (scaleRef.current > 1) {
        const t = e.touches[0]
        panStartRef.current = { x: t.clientX, y: t.clientY, tx: translateRef.current.x, ty: translateRef.current.y }
      }
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dist = getTouchDistance(e.touches)
      const nextScale = Math.min(Math.max(pinchStartScaleRef.current * (dist / pinchStartDistRef.current), 1), 4)
      setScale(nextScale)
      setTranslate((prev) => clampTranslate(prev.x, prev.y, nextScale))
      return
    }

    if (e.touches.length === 1 && scaleRef.current > 1 && panStartRef.current) {
      const t = e.touches[0]
      const dx = t.clientX - panStartRef.current.x
      const dy = t.clientY - panStartRef.current.y
      setTranslate(clampTranslate(panStartRef.current.tx + dx, panStartRef.current.ty + dy, scaleRef.current))
    }
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null
    }
    if (e.touches.length === 0) {
      panStartRef.current = null
      isTouchDraggingRef.current = false
      scheduleTouchSettleReset()
    }
  }

  // Global window listeners for desktop mouse drag / zoomed pan
  useEffect(() => {
    if (!isMouseDragging) return

    function onWindowMouseMove(e: MouseEvent) {
      const drag = mouseDragRef.current
      const el = trackRef.current
      if (!drag || !el) return
      drag.lastX = e.clientX
      const dx = e.clientX - drag.startX
      const dy = e.clientY - drag.startY
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) drag.moved = true

      if (scaleRef.current > 1) {
        setTranslate(clampTranslate(drag.tx + dx, drag.ty + dy, scaleRef.current))
      } else if (images.length > 1) {
        el.scrollLeft = drag.startScrollLeft - dx
      }
    }

    function onWindowMouseUp(e: MouseEvent) {
      const drag = mouseDragRef.current
      const el = trackRef.current
      mouseDragRef.current = null
      setIsMouseDragging(false)

      if (!drag || !el || scaleRef.current > 1 || !drag.moved || images.length <= 1 || el.clientWidth <= 0) {
        return
      }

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

      scrollTrackTo(targetTrack, 'smooth')
      if (targetReal !== currentRef.current) {
        setCurrent(targetReal)
        onIndexChange(targetReal)
      }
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

  // Desktop mouse drag (pan when zoomed; horizontal track scroll when 1x)
  function handleMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    const el = trackRef.current
    if (!el || el.clientWidth <= 0) return
    const wasSnapping = programmaticScrollRef.current
    const pendingTarget = pendingTrackTargetRef.current
    clearSnapCleanup()
    clearTouchSettleTimer()
    pendingTrackTargetRef.current = null
    programmaticScrollRef.current = false
    setIsSnapping(false)

    if (scaleRef.current === 1) {
      if (isLoop) normalizeEdgeCloneIfResting(el, images.length)
      el.scrollLeft = el.scrollLeft
    }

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
      tx: translateRef.current.x,
      ty: translateRef.current.y,
      startTime: Date.now(),
      moved: false,
    }
    setIsMouseDragging(true)
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/95" role="dialog" aria-modal="true" aria-label="Xem ảnh">
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center justify-between px-4 py-3 text-white">
          <span className="text-sm font-medium">{current + 1} / {images.length}</span>
          <div className="flex items-center gap-2">
            {scale > 1 && (
              <button
                type="button"
                onClick={() => { setScale(1); setTranslate({ x: 0, y: 0 }) }}
                className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white hover:bg-white/20"
              >
                1x
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <X size={22} />
            </button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center">
          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            onMouseDown={handleMouseDown}
            onDoubleClick={toggleZoom}
            style={{ touchAction: scale > 1 ? 'none' : 'pan-x pan-y' }}
            className={`flex h-full w-full gap-0 select-none [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              scale > 1
                ? 'overflow-hidden cursor-grab'
                : isMouseDragging
                  ? 'overflow-x-auto overflow-y-hidden snap-none cursor-grabbing'
                  : isSnapping
                    ? 'overflow-x-auto overflow-y-hidden snap-none cursor-grab'
                    : 'overflow-x-auto overflow-y-hidden snap-x snap-mandatory cursor-grab'
            }`}
          >
            {slides.map((slide) => {
              const isActiveReal = !slide.cloneKind && slide.realIndex === current
              const isError = failedMap[slide.img.id]
              return (
                <div
                  key={slide.key}
                  data-lightbox-slide={slide.cloneKind ? undefined : slide.realIndex}
                  data-lightbox-clone={slide.cloneKind}
                  aria-hidden={slide.cloneKind ? true : undefined}
                  className="flex h-full w-full min-w-full shrink-0 grow-0 basis-full snap-center snap-always items-center justify-center px-2"
                >
                  {isError ? (
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <ImageIcon size={36} />
                      <span className="text-sm">Không tải được ảnh</span>
                    </div>
                  ) : (
                    <img
                      src={slide.img.url}
                      alt=""
                      className="pointer-events-none max-h-[82vh] max-w-full h-auto w-auto object-contain object-center select-none"
                      style={
                        isActiveReal
                          ? {
                              transform: `translate3d(${translate.x}px, ${translate.y}px, 0) scale(${scale})`,
                              transition: pinchStartDistRef.current || panStartRef.current || isMouseDragging ? 'none' : 'transform 180ms ease-out',
                            }
                          : undefined
                      }
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      onError={() => setFailedMap((prev) => ({ ...prev, [slide.img.id]: true }))}
                    />
                  )}
                </div>
              )
            })}
          </div>

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); goByStep(-1) }}
                aria-label="Ảnh trước"
                className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); goByStep(1) }}
                aria-label="Ảnh tiếp theo"
                className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25"
              >
                <ChevronRight size={22} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
