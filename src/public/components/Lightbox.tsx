import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Image as ImageIcon, X } from 'lucide-react'
import type { PublicVehicleImage } from '../publicApi'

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
  const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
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
  const goToRef = useRef<(nextIndex: number) => void>(() => {})
  const mouseDragRef = useRef<{
    startX: number
    startY: number
    startScrollLeft: number
    startSlideIndex: number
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

  function clearSnapTimer() {
    if (snapTimerRef.current) {
      clearTimeout(snapTimerRef.current)
      snapTimerRef.current = null
    }
  }

  useEffect(() => clearSnapTimer, [])

  function scrollTrackTo(clamped: number, behavior: ScrollBehavior = 'smooth') {
    const el = trackRef.current
    if (!el || images.length === 0) return
    const targetLeft = clamped * el.clientWidth
    clearSnapTimer()
    if (behavior === 'smooth') {
      programmaticScrollRef.current = true
      setIsSnapping(true)
      el.scrollTo({ left: targetLeft, behavior: 'smooth' })
      snapTimerRef.current = setTimeout(() => {
        if (trackRef.current) {
          trackRef.current.scrollLeft = clamped * trackRef.current.clientWidth
        }
        programmaticScrollRef.current = false
        setIsSnapping(false)
      }, 360)
    } else {
      el.scrollLeft = targetLeft
      programmaticScrollRef.current = false
      setIsSnapping(false)
    }
  }

  // Jump to initial index immediately on open
  useEffect(() => {
    setCurrent(index)
    setScale(1)
    setTranslate({ x: 0, y: 0 })
    const el = trackRef.current
    if (el) {
      el.scrollLeft = index * el.clientWidth
    }
  }, [index])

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
      node.scrollLeft = currentRef.current * node.clientWidth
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

  // Preload adjacent high-res images once per URL
  useEffect(() => {
    const adjacent = [current - 1, current + 1].filter((i) => i >= 0 && i < images.length)
    for (const i of adjacent) {
      const url = images[i].url
      if (url && !preloadedUrlsRef.current.has(url)) {
        preloadedUrlsRef.current.add(url)
        const img = new Image()
        img.src = url
      }
    }
  }, [current, images])

  function goTo(nextIndex: number) {
    const clamped = Math.min(Math.max(nextIndex, 0), images.length - 1)
    setScale(1)
    setTranslate({ x: 0, y: 0 })
    scrollTrackTo(clamped, 'smooth')
    if (clamped !== currentRef.current) {
      setCurrent(clamped)
      onIndexChange(clamped)
    }
  }
  goToRef.current = goTo

  // Keyboard navigation (ArrowLeft, ArrowRight, Escape)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCloseRef.current()
      else if (e.key === 'ArrowLeft') goToRef.current(currentRef.current - 1)
      else if (e.key === 'ArrowRight') goToRef.current(currentRef.current + 1)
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
    const next = Math.min(Math.max(Math.round(el.scrollLeft / el.clientWidth), 0), images.length - 1)
    if (next !== current) {
      setCurrent(next)
      onIndexChange(next)
    }
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    clearSnapTimer()
    programmaticScrollRef.current = false
    setIsSnapping(false)

    if (e.touches.length === 2) {
      panStartRef.current = null
      pinchStartDistRef.current = getTouchDistance(e.touches)
      pinchStartScaleRef.current = scaleRef.current
      // Keep active slide centered if finger 1 nudged scrollLeft before finger 2 landed
      const el = trackRef.current
      if (el) {
        el.scrollLeft = currentRef.current * el.clientWidth
      }
      return
    }

    if (e.touches.length === 1) {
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

      let targetIndex = Math.round(el.scrollLeft / width)
      if (velocity > 0.35 && Math.abs(dx) > 25) {
        targetIndex = dx < 0 ? drag.startSlideIndex + 1 : drag.startSlideIndex - 1
      }
      targetIndex = Math.min(Math.max(targetIndex, 0), images.length - 1)

      scrollTrackTo(targetIndex, 'smooth')
      if (targetIndex !== currentRef.current) {
        setCurrent(targetIndex)
        onIndexChange(targetIndex)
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
    if (!el) return
    const wasSnapping = programmaticScrollRef.current
    clearSnapTimer()
    programmaticScrollRef.current = false
    setIsSnapping(false)
    if (scaleRef.current === 1) {
      el.scrollLeft = el.scrollLeft
    }
    mouseDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: el.scrollLeft,
      startSlideIndex: wasSnapping
        ? currentRef.current
        : el.clientWidth > 0
          ? Math.round(el.scrollLeft / el.clientWidth)
          : 0,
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
            {images.map((img, i) => {
              const isActive = i === current
              const isError = failedMap[img.id]
              return (
                <div
                  key={img.id}
                  data-lightbox-slide={i}
                  className="flex h-full w-full min-w-full shrink-0 grow-0 basis-full snap-center snap-always items-center justify-center px-2"
                >
                  {isError ? (
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <ImageIcon size={36} />
                      <span className="text-sm">Không tải được ảnh</span>
                    </div>
                  ) : (
                    <img
                      src={img.url}
                      alt=""
                      className="pointer-events-none max-h-[82vh] max-w-full h-auto w-auto object-contain object-center select-none"
                      style={
                        isActive
                          ? {
                              transform: `translate3d(${translate.x}px, ${translate.y}px, 0) scale(${scale})`,
                              transition: pinchStartDistRef.current || panStartRef.current || isMouseDragging ? 'none' : 'transform 180ms ease-out',
                            }
                          : undefined
                      }
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      onError={() => setFailedMap((prev) => ({ ...prev, [img.id]: true }))}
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
                onClick={(e) => { e.stopPropagation(); goTo(current - 1) }}
                disabled={current === 0}
                aria-label="Ảnh trước"
                className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 disabled:pointer-events-none disabled:opacity-25"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); goTo(current + 1) }}
                disabled={current === images.length - 1}
                aria-label="Ảnh tiếp theo"
                className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 disabled:pointer-events-none disabled:opacity-25"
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
