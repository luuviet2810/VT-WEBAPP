import { useEffect, useState, type RefObject } from 'react'

const EDGE_WIDTH = 48
const DIRECTION_SLOP = 12
const SNAP_DISTANCE = 85
const MOBILE = '(max-width: 767px)'
const EDITOR = 'input, textarea, select, [contenteditable], [role="slider"], [data-no-sidebar-swipe]'
const INTERACTIVE = 'img, video, canvas, [draggable="true"]'

function blockedTarget(target: Element, boundary: Element, opening: boolean) {
  if (target.closest(EDITOR) || (opening && target.closest(INTERACTIVE))) return true
  for (let el: Element | null = target; el && el !== boundary; el = el.parentElement) {
    const style = getComputedStyle(el)
    // Leave horizontal galleries/tables, drag handles and independent dialogs alone.
    if (style.position === 'fixed' || el.matches('[role="dialog"], [aria-modal="true"]')) return true
    if (style.touchAction === 'none' || (opening && /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1)) return true
  }
  return false
}

/** Return the live drawer fraction while a deliberate horizontal touch is in progress. */
export function useSidebarSwipe(root: RefObject<HTMLDivElement>, isOpen: boolean, setOpen: (open: boolean) => void) {
  const [progress, setProgress] = useState<number | null>(null)

  useEffect(() => {
    const element = root.current
    if (!element) return
    const mobile = window.matchMedia(MOBILE)
    let gesture: { id: number; x: number; y: number; time: number; width: number; active: boolean; distance: number } | null = null

    const cancel = () => {
      gesture = null
      setProgress(null)
    }
    const start = (event: TouchEvent) => {
      cancel()
      if (!mobile.matches || event.touches.length !== 1 || !(event.target instanceof Element)) return
      const touch = event.touches[0]
      const boundary = event.target.closest(isOpen ? '[data-mobile-sidebar], [data-sidebar-overlay]' : '[data-sidebar-main]')
      if (!boundary || !element.contains(boundary) || blockedTarget(event.target, boundary, !isOpen)) return
      // Reserve a narrow strip; the rest of the page keeps normal scrolling and gestures.
      if (!isOpen && touch.clientX > EDGE_WIDTH) return
      const drawer = element.querySelector<HTMLElement>('[data-mobile-sidebar]')
      if (!drawer || drawer.offsetWidth === 0) return
      gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, time: performance.now(), width: drawer.offsetWidth, active: false, distance: 0 }
    }
    const move = (event: TouchEvent) => {
      if (!gesture) return
      if (event.touches.length !== 1 || !mobile.matches) { cancel(); return }
      const touch = Array.from(event.touches).find(t => t.identifier === gesture?.id)
      if (!touch) { cancel(); return }
      const dx = touch.clientX - gesture.x
      const dy = touch.clientY - gesture.y
      const distance = isOpen ? -dx : dx
      if (!gesture.active) {
        if (Math.abs(dy) > DIRECTION_SLOP && Math.abs(dy) >= Math.abs(dx)) { cancel(); return }
        if (distance < -DIRECTION_SLOP) { cancel(); return }
        if (distance < DIRECTION_SLOP || distance < Math.abs(dy) * 1.5) return
        // Browser/OS has already claimed this touch (e.g. system Back).
        if (!event.cancelable && Math.abs(dy) > DIRECTION_SLOP) { cancel(); return }
        gesture.active = true
      }
      if (event.cancelable) event.preventDefault()
      gesture.distance = Math.max(0, distance)
      const fraction = Math.min(1, gesture.distance / gesture.width)
      setProgress(isOpen ? 1 - fraction : fraction)
    }
    const end = (event: TouchEvent) => {
      if (!gesture) return
      if (gesture.active && Array.from(event.changedTouches).some(t => t.identifier === gesture?.id)) {
        if (event.cancelable) event.preventDefault()
        const velocity = gesture.distance / Math.max(1, performance.now() - gesture.time)
        if (gesture.distance >= SNAP_DISTANCE || (gesture.distance >= 38 && velocity >= 0.45)) setOpen(!isOpen)
      }
      cancel()
    }
    const resize = () => {
      cancel()
      if (!mobile.matches) setOpen(false)
    }

    element.addEventListener('touchstart', start, { passive: true, capture: true })
    element.addEventListener('touchmove', move, { passive: false, capture: true })
    element.addEventListener('touchend', end, { passive: false, capture: true })
    element.addEventListener('touchcancel', cancel, true)
    mobile.addEventListener('change', resize)
    return () => {
      element.removeEventListener('touchstart', start, true)
      element.removeEventListener('touchmove', move, true)
      element.removeEventListener('touchend', end, true)
      element.removeEventListener('touchcancel', cancel, true)
      mobile.removeEventListener('change', resize)
    }
  }, [root, isOpen, setOpen])

  return progress
}
