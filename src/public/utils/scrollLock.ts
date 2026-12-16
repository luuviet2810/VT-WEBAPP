import { useEffect } from 'react'

interface SavedStyles {
  scrollY: number
  htmlOverflow: string
  bodyOverflow: string
  htmlOverscrollY: string
  bodyOverscrollY: string
}

const activeTokens = new Set<symbol>()
let savedStyles: SavedStyles | null = null

function applyLock(): void {
  if (typeof document === 'undefined' || savedStyles !== null) return
  const html = document.documentElement
  const body = document.body
  savedStyles = {
    scrollY: window.scrollY || html.scrollTop || body.scrollTop || 0,
    htmlOverflow: html.style.overflow,
    bodyOverflow: body.style.overflow,
    htmlOverscrollY: html.style.overscrollBehaviorY,
    bodyOverscrollY: body.style.overscrollBehaviorY,
  }
  html.style.overflow = 'hidden'
  body.style.overflow = 'hidden'
  html.style.overscrollBehaviorY = 'contain'
  body.style.overscrollBehaviorY = 'contain'
}

function restoreStyles(): void {
  if (typeof document === 'undefined' || savedStyles === null) return
  const snapshot = savedStyles
  savedStyles = null

  const html = document.documentElement
  const body = document.body
  html.style.overflow = snapshot.htmlOverflow
  body.style.overflow = snapshot.bodyOverflow
  html.style.overscrollBehaviorY = snapshot.htmlOverscrollY
  body.style.overscrollBehaviorY = snapshot.bodyOverscrollY

  const currentY = window.scrollY || html.scrollTop || 0
  if (Math.abs(currentY - snapshot.scrollY) > 1) {
    window.scrollTo(0, snapshot.scrollY)
  }
}

export function acquireScrollLock(token: symbol): void {
  if (activeTokens.has(token)) return
  if (activeTokens.size === 0) {
    applyLock()
  }
  activeTokens.add(token)
}

export function releaseScrollLock(token: symbol): void {
  if (!activeTokens.has(token)) return
  activeTokens.delete(token)
  if (activeTokens.size === 0) {
    restoreStyles()
  }
}

export function resetAllScrollLocks(): void {
  activeTokens.clear()
  restoreStyles()
}

export function getActiveScrollLockCount(): number {
  return activeTokens.size
}

export function usePublicScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return
    const token = Symbol('public-scroll-lock')
    acquireScrollLock(token)
    return () => {
      releaseScrollLock(token)
    }
  }, [locked])
}
