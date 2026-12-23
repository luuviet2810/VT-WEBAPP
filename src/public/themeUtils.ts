import type { WebsiteDesignConfig } from '../modules/website-builder/types/builder'
import { normalizeDesignConfig } from '../modules/website-builder/utils/designConfig'

export type BrandPaletteId =
  | 'classic-navy'
  | 'royal-blue'
  | 'ocean-teal'
  | 'forest-green'
  | 'burgundy'
  | 'graphite'
  | 'royal-purple'
  | 'copper-brown'
  | 'sport-red'
  | 'midnight-gold'

export type ThemePresetId = 'default' | 'neon-sport' | BrandPaletteId
export type BackgroundSizeMode = 'cover' | 'contain' | 'auto'
export type BackgroundPositionMode = 'center' | 'top' | 'bottom' | 'left' | 'right'
export type BackgroundAttachmentMode = 'scroll' | 'fixed'

export interface BrandPaletteDefinition {
  id: BrandPaletteId
  label: string
  subtitle: string
  primary: string
  accent: string
  softSurface: string
  pageBackground: string
  white: string
}

export const BRAND_PALETTES: readonly BrandPaletteDefinition[] = [
  {
    id: 'classic-navy',
    label: 'Classic Navy',
    subtitle: 'Chuẩn mực VT AUTO — tin cậy, chuyên nghiệp',
    primary: '#13233B',
    accent: '#365674',
    softSurface: '#DCE7EF',
    pageBackground: '#F2F6F9',
    white: '#FFFFFF',
  },
  {
    id: 'royal-blue',
    label: 'Royal Blue',
    subtitle: 'Xanh dương hiện đại — rõ nét, năng động',
    primary: '#1746A2',
    accent: '#2563EB',
    softSurface: '#DBEAFE',
    pageBackground: '#F0F5FF',
    white: '#FFFFFF',
  },
  {
    id: 'ocean-teal',
    label: 'Ocean Teal',
    subtitle: 'Xanh ngọc sâu — tinh tế, thân thiện',
    primary: '#115E59',
    accent: '#0D9488',
    softSurface: '#CCFBF1',
    pageBackground: '#F0F9F8',
    white: '#FFFFFF',
  },
  {
    id: 'forest-green',
    label: 'Forest Green',
    subtitle: 'Xanh rêu trầm — bền vững, điềm đạm',
    primary: '#244D38',
    accent: '#40845D',
    softSurface: '#DCEADF',
    pageBackground: '#F3F7F3',
    white: '#FFFFFF',
  },
  {
    id: 'burgundy',
    label: 'Burgundy',
    subtitle: 'Đỏ rượu vang — sang trọng, khác biệt',
    primary: '#701F38',
    accent: '#A63D55',
    softSurface: '#F0DCE3',
    pageBackground: '#FAF4F6',
    white: '#FFFFFF',
  },
  {
    id: 'graphite',
    label: 'Graphite',
    subtitle: 'Xám than chì — tối giản, kỹ thuật',
    primary: '#20252B',
    accent: '#515B65',
    softSurface: '#DCE0E4',
    pageBackground: '#F3F4F6',
    white: '#FFFFFF',
  },
  {
    id: 'royal-purple',
    label: 'Royal Purple',
    subtitle: 'Tím hoàng gia — nổi bật, cao cấp',
    primary: '#4C1D95',
    accent: '#7C3AED',
    softSurface: '#EDE9FE',
    pageBackground: '#F7F5FC',
    white: '#FFFFFF',
  },
  {
    id: 'copper-brown',
    label: 'Copper Brown',
    subtitle: 'Nâu đồng ấm — cổ điển, vững chãi',
    primary: '#70452D',
    accent: '#A66A42',
    softSurface: '#EADBCD',
    pageBackground: '#FAF6F1',
    white: '#FFFFFF',
  },
  {
    id: 'sport-red',
    label: 'Sport Red',
    subtitle: 'Đỏ thể thao — mạnh mẽ, thu hút',
    primary: '#991B1B',
    accent: '#DC2626',
    softSurface: '#FEE2E2',
    pageBackground: '#FFF5F5',
    white: '#FFFFFF',
  },
  {
    id: 'midnight-gold',
    label: 'Midnight Gold',
    subtitle: 'Than đêm & Vàng đồng — đẳng cấp showroom',
    primary: '#24272C',
    accent: '#B69A60',
    softSurface: '#EDE4D1',
    pageBackground: '#F8F6F0',
    white: '#FFFFFF',
  },
] as const

const PALETTE_BY_ID = new Map<string, BrandPaletteDefinition>(
  BRAND_PALETTES.map((p) => [p.id, p]),
)

export interface PublicTheme {
  preset: ThemePresetId
  primary: string
  primaryHover: string
  primaryText: string
  secondary: string
  secondaryText: string
  accent: string
  softSurface: string
  pageBackground: string
  surface: string
  footerBackground: string
  text: string
  border: string
  borderStrong: string
  muted: string
  focusRing: string
  onPrimary: string
  onAccent: string
  gradient: string
  // Legacy aliases kept for backward compatibility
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
    softSurface: string
    pageBackground: string
    footerBackground: string
    text: string
    gradient: string
  }
> = {
  default: {
    label: 'Classic Navy (VT AUTO)',
    subtitle: 'Navy #13233B & Trắng — thanh lịch, chuẩn mực',
    primary: '#13233B',
    secondary: '#13233B',
    accent: '#365674',
    softSurface: '#DCE7EF',
    pageBackground: '#F2F6F9',
    footerBackground: '#13233B',
    text: '#13233B',
    gradient: 'linear-gradient(135deg, #13233B 0%, #365674 100%)',
  },
  'neon-sport': {
    label: 'Modern Sport (TUAN AUTO)',
    subtitle: 'Electric Blue #2563EB, Trắng & Violet #7C3AED — thể thao hiện đại',
    primary: '#2563eb',
    secondary: '#10132f',
    accent: '#7c3aed',
    softSurface: '#DBEAFE',
    pageBackground: '#f6f8ff',
    footerBackground: '#10132f',
    text: '#0f172a',
    gradient: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 55%, #7c3aed 100%)',
  },
  ...Object.fromEntries(
    BRAND_PALETTES.map((p) => [
      p.id,
      {
        label: p.label,
        subtitle: p.subtitle,
        primary: p.primary,
        secondary: p.primary,
        accent: p.accent,
        softSurface: p.softSurface,
        pageBackground: p.pageBackground,
        footerBackground: p.primary,
        text: p.primary,
        gradient: `linear-gradient(135deg, ${p.primary} 0%, ${p.accent} 100%)`,
      },
    ]),
  ) as Record<
    BrandPaletteId,
    {
      label: string
      subtitle: string
      primary: string
      secondary: string
      accent: string
      softSurface: string
      pageBackground: string
      footerBackground: string
      text: string
      gradient: string
    }
  >,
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

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA)
  const l2 = relativeLuminance(hexB)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

export function pickAccessibleOnColor(bgHex: string, darkCandidate = '#13233B'): string {
  const whiteContrast = contrastRatio(bgHex, '#ffffff')
  const darkContrast = contrastRatio(bgHex, darkCandidate)
  return whiteContrast >= 4.5 || whiteContrast >= darkContrast ? '#ffffff' : darkCandidate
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

export function resolvePaletteId(rawPreset: unknown): ThemePresetId {
  if (typeof rawPreset !== 'string') return 'classic-navy'
  const clean = rawPreset.trim().toLowerCase()
  if (clean === 'default') return 'default'
  if (clean === 'neon-sport') return 'neon-sport'
  if (PALETTE_BY_ID.has(clean)) return clean as BrandPaletteId
  return 'classic-navy'
}

export function deriveThemeFromBranding(raw: Record<string, unknown>): PublicTheme {
  const preset = resolvePaletteId(raw.themePreset)
  const base = THEME_PRESETS[preset]
  const pickHex = (key: string, fallback: string) =>
    typeof raw[key] === 'string' && /^#[0-9a-f]{3,6}$/i.test(raw[key].trim())
      ? normalizeHex(raw[key].trim(), fallback)
      : fallback

  const primary = pickHex('primaryColor', base.primary)
  const secondary = pickHex('themeSecondaryColor', base.secondary)
  const accent = pickHex('themeAccentColor', base.accent)
  const softSurface = pickHex('themeSoftSurface', base.softSurface)

  const pageBackground =
    typeof raw.themePageBackground === 'string' && /^#[0-9a-f]{3,6}$/i.test(raw.themePageBackground.trim())
      ? normalizeHex(raw.themePageBackground.trim(), base.pageBackground)
      : base.pageBackground

  const footerBackground =
    typeof raw.themeFooterBackground === 'string' && /^#[0-9a-f]{3,6}$/i.test(raw.themeFooterBackground.trim())
      ? normalizeHex(raw.themeFooterBackground.trim(), base.footerBackground)
      : primary

  const text = pickHex('themeTextColor', base.text)
  const gradient =
    typeof raw.themeGradient === 'string' && raw.themeGradient.trim()
      ? raw.themeGradient.trim()
      : preset === 'neon-sport'
        ? `linear-gradient(135deg, ${primary} 0%, ${mixHex(primary, accent, 0.5)} 55%, ${accent} 100%)`
        : `linear-gradient(135deg, ${primary} 0%, ${accent} 100%)`

  const primaryHover = mixHex(primary, '#000000', 0.14)
  const primaryText = contrastRatio(primary, '#ffffff') >= 4.5 ? primary : mixHex(primary, '#000000', 0.25)
  const secondaryText = mixHex(primary, '#526071', 0.78)
  const border = mixHex('#ffffff', softSurface, 0.72)
  const borderStrong = mixHex(softSurface, primary, 0.24)
  const muted = mixHex('#ffffff', softSurface, 0.5)
  const focusRing = hexWithAlpha(accent, 0.3)
  const onPrimary = pickAccessibleOnColor(primary)
  const onAccent = pickAccessibleOnColor(accent, primary)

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
    primaryHover,
    primaryText,
    secondary,
    secondaryText,
    accent,
    softSurface,
    pageBackground,
    surface: '#ffffff',
    footerBackground,
    text,
    border,
    borderStrong,
    muted,
    focusRing,
    onPrimary,
    onAccent,
    gradient,
    primaryDark: primaryHover,
    primarySoft: softSurface,
    accentSoft: mixHex('#ffffff', accent, 0.14),
    borderTint: border,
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
