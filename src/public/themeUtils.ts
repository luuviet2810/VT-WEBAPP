import type { WebsiteDesignConfig } from '../modules/website-builder/types/builder'
import { normalizeDesignConfig } from '../modules/website-builder/utils/designConfig'

export type ThemePresetId = 'default' | 'neon-sport'
export type BackgroundSizeMode = 'cover' | 'contain' | 'auto'
export type BackgroundPositionMode = 'center' | 'top' | 'bottom' | 'left' | 'right'
export type BackgroundAttachmentMode = 'scroll' | 'fixed'

export interface PublicTheme {
  preset: ThemePresetId
  primary: string
  secondary: string
  accent: string
  pageBackground: string
  footerBackground: string
  text: string
  gradient: string
  // Derived shades for cohesive automatic styling
  primaryDark: string
  primarySoft: string
  accentSoft: string
  borderTint: string
  // Background image customization
  bgDesktopUrl: string
  bgMobileUrl: string
  bgHeaderUrl: string
  bgFooterUrl: string
  bgOpacity: number
  bgSize: BackgroundSizeMode
  bgPosition: BackgroundPositionMode
  bgOverlayColor: string
  bgOverlayOpacity: number
  bgBlur: number
  bgAttachment: BackgroundAttachmentMode
  bgHeaderOpacity: number
  bgFooterOpacity: number
  designConfig: WebsiteDesignConfig
}

export const THEME_PRESETS: Record<
  ThemePresetId,
  {
    label: string
    subtitle: string
    primary: string
    secondary: string
    accent: string
    pageBackground: string
    footerBackground: string
    text: string
    gradient: string
  }
> = {
  default: {
    label: 'Classic Navy (VT AUTO)',
    subtitle: 'Navy #14243E & Trắng — thanh lịch, chuẩn mực',
    primary: '#1f59a8',
    secondary: '#14243e',
    accent: '#2684df',
    pageBackground: '#f5f8fc',
    footerBackground: '#14243e',
    text: '#0f172a',
    gradient: 'linear-gradient(135deg, #1f59a8 0%, #2684df 100%)',
  },
  'neon-sport': {
    label: 'Modern Sport (TUAN AUTO)',
    subtitle: 'Electric Blue #2563EB, Trắng & Violet #7C3AED — thể thao hiện đại',
    primary: '#2563eb',
    secondary: '#10132f',
    accent: '#7c3aed',
    pageBackground: '#f6f8ff',
    footerBackground: '#10132f',
    text: '#0f172a',
    gradient: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 55%, #7c3aed 100%)',
  },
}

function normalizeHex(hex: string, fallback: string): string {
  const clean = hex.trim()
  if (/^#[0-9a-f]{6}$/i.test(clean)) return clean.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(clean)) {
    const [, r, g, b] = clean
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return fallback
}

function hexToRgb(hex: string): [number, number, number] {
  const full = normalizeHex(hex, '#2563eb').slice(1)
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ]
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('')}`
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgb(hexA)
  const [r2, g2, b2] = hexToRgb(hexB)
  const t = Math.max(0, Math.min(1, weightB))
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t)
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex)
  const a = Math.max(0, Math.min(1, alpha))
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  if (!Number.isFinite(num)) return fallback
  return Math.max(min, Math.min(max, num))
}

function safeWebUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!trimmed) return ''
  try {
    const url = new URL(trimmed)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}

export function deriveThemeFromBranding(raw: Record<string, unknown>): PublicTheme {
  const preset: ThemePresetId = raw.themePreset === 'neon-sport' ? 'neon-sport' : 'default'
  const base = THEME_PRESETS[preset]
  const pickHex = (key: string, fallback: string) =>
    typeof raw[key] === 'string' && /^#[0-9a-f]{3,6}$/i.test(raw[key].trim())
      ? normalizeHex(raw[key].trim(), fallback)
      : fallback

  const primary = pickHex('primaryColor', base.primary)
  const secondary = pickHex('themeSecondaryColor', base.secondary)
  const accent = pickHex('themeAccentColor', base.accent)

  const pageBackground =
    typeof raw.themePageBackground === 'string' && /^#[0-9a-f]{3,6}$/i.test(raw.themePageBackground.trim())
      ? normalizeHex(raw.themePageBackground.trim(), base.pageBackground)
      : preset === 'default'
        ? base.pageBackground
        : mixHex('#ffffff', primary, 0.04)

  const footerBackground =
    typeof raw.themeFooterBackground === 'string' && /^#[0-9a-f]{3,6}$/i.test(raw.themeFooterBackground.trim())
      ? normalizeHex(raw.themeFooterBackground.trim(), base.footerBackground)
      : secondary

  const text = pickHex('themeTextColor', base.text)
  const gradient =
    typeof raw.themeGradient === 'string' && raw.themeGradient.trim()
      ? raw.themeGradient.trim()
      : preset === 'default'
        ? `linear-gradient(135deg, ${primary} 0%, ${accent} 100%)`
        : `linear-gradient(135deg, ${primary} 0%, ${mixHex(primary, accent, 0.5)} 55%, ${accent} 100%)`

  const bgSize: BackgroundSizeMode =
    raw.bgSize === 'contain' || raw.bgSize === 'auto' ? raw.bgSize : 'cover'
  const bgPosition: BackgroundPositionMode =
    raw.bgPosition === 'top' ||
    raw.bgPosition === 'bottom' ||
    raw.bgPosition === 'left' ||
    raw.bgPosition === 'right'
      ? raw.bgPosition
      : 'center'
  const bgAttachment: BackgroundAttachmentMode = raw.bgAttachment === 'fixed' ? 'fixed' : 'scroll'

  return {
    preset,
    primary,
    secondary,
    accent,
    pageBackground,
    footerBackground,
    text,
    gradient,
    primaryDark: mixHex(primary, '#0f172a', 0.28),
    primarySoft: mixHex('#ffffff', primary, 0.1),
    accentSoft: mixHex('#ffffff', accent, 0.1),
    borderTint: hexWithAlpha(primary, 0.18),
    bgDesktopUrl: safeWebUrl(raw.bgDesktopUrl),
    bgMobileUrl: safeWebUrl(raw.bgMobileUrl),
    bgHeaderUrl: safeWebUrl(raw.bgHeaderUrl),
    bgFooterUrl: safeWebUrl(raw.bgFooterUrl),
    bgOpacity: clampNumber(raw.bgOpacity, 0, 100, 18),
    bgSize,
    bgPosition,
    bgOverlayColor: pickHex('bgOverlayColor', '#ffffff'),
    bgOverlayOpacity: clampNumber(raw.bgOverlayOpacity, 0, 95, 65),
    bgBlur: clampNumber(raw.bgBlur, 0, 16, 0),
    bgAttachment,
    bgHeaderOpacity: clampNumber(raw.bgHeaderOpacity, 0, 100, 22),
    bgFooterOpacity: clampNumber(raw.bgFooterOpacity, 0, 100, 22),
    designConfig: normalizeDesignConfig(raw.designConfig),
  }
}
