import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Image as ImageIcon, X } from 'lucide-react'
import type { PublicVehicleImage } from '../publicApi'

/**
 * Fullscreen Lightbox:
 * - Pinch-to-zoom (2 fingers) & double-tap/double-click zoom
 * - Pan when zoomed (1x - 4x); swipe prev/next only at 1x (no gesture conflict)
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
  const [swipeOffsetX, setSwipeOffsetX] = useState(0)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const savedScrollY = useRef(0)
  const lastTapRef = useRef<number>(0)
  const pinchStartDistRef = useRef<number | null>(null)
  const pinchStartScaleRef = useRef<number>(1)
  const panStartRef = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null)
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null)
  const mouseDownRef = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null)

  useEffect(() => {
    setCurrent(index)
    setScale(1)
    setTranslate({ x: 0, y: 0 })
    setFailedSrc(null)
  }, [index])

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

  // Preload adjacent high-res images
  useEffect(() => {
    const adjacent = [current - 1, current + 1].filter((i) => i >= 0 && i < images.length)
    for (const i of adjacent) {
      const img = new Image()
      img.src = images[i].url
    }
  }, [current, images])

  function goTo(nextIndex: number) {
    const clamped = Math.min(Math.max(nextIndex, 0), images.length - 1)
    if (clamped === current) return
    setCurrent(clamped)
    setScale(1)
    setTranslate({ x: 0, y: 0 })
    setSwipeOffsetX(0)
    setFailedSrc(null)
    onIndexChange(clamped)
  }

  // Keyboard navigation (ArrowLeft, ArrowRight, Escape)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') goTo(current - 1)
      else if (e.key === 'ArrowRight') goTo(current + 1)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [current, images.length])

  function clampTranslate(tx: number, ty: number, nextScale: number) {
    const el = containerRef.current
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

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2) {
      swipeStartRef.current = null
      panStartRef.current = null
      setSwipeOffsetX(0)
      pinchStartDistRef.current = getTouchDistance(e.touches)
      pinchStartScaleRef.current = scale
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

      const t = e.touches[0]
      if (scale > 1) {
        panStartRef.current = { x: t.clientX, y: t.clientY, tx: translate.x, ty: translate.y }
        swipeStartRef.current = null
      } else {
        swipeStartRef.current = { x: t.clientX, y: t.clientY, time: now }
        panStartRef.current = null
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

    if (e.touches.length === 1) {
      const t = e.touches[0]
      if (scale > 1 && panStartRef.current) {
        const dx = t.clientX - panStartRef.current.x
        const dy = t.clientY - panStartRef.current.y
        setTranslate(clampTranslate(panStartRef.current.tx + dx, panStartRef.current.ty + dy, scale))
      } else if (scale === 1 && swipeStartRef.current) {
        const dx = t.clientX - swipeStartRef.current.x
        const dy = t.clientY - swipeStartRef.current.y
        if (Math.abs(dx) > Math.abs(dy)) {
          setSwipeOffsetX(dx)
        }
      }
    }
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null
    }
    if (e.touches.length === 0) {
      panStartRef.current = null
      if (scale === 1 && swipeStartRef.current) {
        const elapsed = Date.now() - swipeStartRef.current.time
        const dx = swipeOffsetX
        swipeStartRef.current = null
        setSwipeOffsetX(0)
        const threshold = elapsed < 250 ? 30 : 60
        if (dx <= -threshold && current < images.length - 1) goTo(current + 1)
        else if (dx >= threshold && current > 0) goTo(current - 1)
      }
    }
  }

  // Desktop mouse drag (pan when zoomed, swipe when 1x)
  function handleMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    mouseDownRef.current = { x: e.clientX, y: e.clientY, tx: translate.x, ty: translate.y, moved: false }
  }

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!mouseDownRef.current) return
    const dx = e.clientX - mouseDownRef.current.x
    const dy = e.clientY - mouseDownRef.current.y
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) mouseDownRef.current.moved = true
    if (scale > 1) {
      setTranslate(clampTranslate(mouseDownRef.current.tx + dx, mouseDownRef.current.ty + dy, scale))
    } else if (images.length > 1) {
      setSwipeOffsetX(dx)
    }
  }

  function handleMouseUp() {
    if (!mouseDownRef.current) return
    const dx = swipeOffsetX
    mouseDownRef.current = null
    setSwipeOffsetX(0)
    if (scale === 1 && images.length > 1) {
      if (dx <= -60 && current < images.length - 1) goTo(current + 1)
      else if (dx >= 60 && current > 0) goTo(current - 1)
    }
  }

  const activeImage = images[current]
  const isError = failedSrc === activeImage?.url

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

        <div
          ref={containerRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onDoubleClick={toggleZoom}
          className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2 touch-none select-none"
        >
          {isError ? (
            <div className="flex flex-col items-center gap-2 text-slate-400">
              <ImageIcon size={36} />
              <span className="text-sm">Không tải được ảnh</span>
            </div>
          ) : (
            <img
              src={activeImage.url}
              alt=""
              className="max-h-[82vh] max-w-full object-contain select-none"
              style={{
                transform: `translate3d(${translate.x + swipeOffsetX * 0.4}px, ${translate.y}px, 0) scale(${scale})`,
                transition: pinchStartDistRef.current || panStartRef.current || mouseDownRef.current ? 'none' : 'transform 180ms ease-out',
                cursor: scale > 1 ? 'grab' : 'zoom-in',
              }}
              draggable={false}
              onError={() => setFailedSrc(activeImage.url)}
            />
          )}

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); goTo(current - 1) }}
                disabled={current === 0}
                aria-label="Ảnh trước"
                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 disabled:pointer-events-none disabled:opacity-25"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); goTo(current + 1) }}
                disabled={current === images.length - 1}
                aria-label="Ảnh tiếp theo"
                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 disabled:pointer-events-none disabled:opacity-25"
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
