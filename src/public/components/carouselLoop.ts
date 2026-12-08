import type { PublicVehicleImage } from '../publicApi'

export interface LoopTrackSlide {
  key: string
  img: PublicVehicleImage
  realIndex: number
  cloneKind?: 'start' | 'end'
}

/**
 * Builds horizontal track slides. When count >= 2, wraps [last, ...real, first]
 * so both directions transition seamlessly with no gap or jump.
 */
export function buildLoopSlides(images: PublicVehicleImage[]): LoopTrackSlide[] {
  if (images.length === 0) return []
  if (images.length === 1) {
    return [{ key: images[0].id, img: images[0], realIndex: 0 }]
  }
  return [
    {
      key: `clone-start-${images[images.length - 1].id}`,
      img: images[images.length - 1],
      realIndex: images.length - 1,
      cloneKind: 'start',
    },
    ...images.map((img, i) => ({ key: img.id, img, realIndex: i })),
    {
      key: `clone-end-${images[0].id}`,
      img: images[0],
      realIndex: 0,
      cloneKind: 'end',
    },
  ]
}

export function toRealIndex(trackIdx: number, count: number): number {
  if (count <= 1) return 0
  if (trackIdx <= 0) return count - 1
  if (trackIdx >= count + 1) return 0
  return trackIdx - 1
}

export function toTrackIndex(realIdx: number, count: number): number {
  if (count <= 1) return 0
  return Math.min(Math.max(realIdx, 0), count - 1) + 1
}

/**
 * Instantly repositions scrollLeft without CSS scroll-snap animation or flicker.
 */
export function teleportTrackTo(el: HTMLDivElement, targetTrack: number): void {
  if (el.clientWidth <= 0) return
  const prevSnap = el.style.scrollSnapType
  el.style.scrollSnapType = 'none'
  el.scrollLeft = targetTrack * el.clientWidth
  void el.offsetLeft
  el.style.scrollSnapType = prevSnap
}

/**
 * If track is resting right on a boundary clone (track 0 or count + 1),
 * silently teleports it to its matching real slide [count or 1] before a new gesture starts.
 */
export function normalizeEdgeCloneIfResting(el: HTMLDivElement, count: number): boolean {
  if (count <= 1 || el.clientWidth <= 0) return false
  if (el.scrollLeft <= 2) {
    teleportTrackTo(el, count)
    return true
  }
  if (el.scrollLeft >= (count + 1) * el.clientWidth - 2) {
    teleportTrackTo(el, 1)
    return true
  }
  return false
}
