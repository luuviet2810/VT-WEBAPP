export type BuilderTab = 'overview' | 'brand' | 'layout' | 'backgrounds' | 'presets' | 'history'
export type BuilderDevice = 'desktop' | 'tablet' | 'mobile'

export const BUILDER_ELEMENT_IDS = [
  'page',
  'header',
  'logo',
  'navigation',
  'search-bar',
  'filter-section',
  'vehicle-listing',
  'vehicle-card',
  'vehicle-image',
  'vehicle-name',
  'vehicle-specs',
  'vehicle-price',
  'request-button',
  'contact-button',
  'footer',
  'footer-contact',
  'footer-addresses',
  'footer-social',
  'footer-copyright',
] as const

export type ElementId = (typeof BUILDER_ELEMENT_IDS)[number]

export type ElementCategory = 'container' | 'text' | 'button' | 'image'

export type SupportedFontFamily =
  | ''
  | 'Inter, system-ui, sans-serif'
  | '"Plus Jakarta Sans", system-ui, sans-serif'
  | '"Be Vietnam Pro", system-ui, sans-serif'
  | 'Montserrat, system-ui, sans-serif'
  | 'Georgia, serif'

export interface ElementStyleProps {
  // Typography
  fontFamily?: SupportedFontFamily
  fontSize?: string
  fontWeight?: string
  color?: string
  textAlign?: 'left' | 'center' | 'right'
  lineHeight?: string
  letterSpacing?: string
  textTransform?: 'none' | 'uppercase' | 'capitalize'
  // Surface & Container
  backgroundColor?: string
  backgroundGradient?: string
  backgroundImage?: string
  borderColor?: string
  borderWidth?: string
  borderStyle?: 'solid' | 'dashed' | 'none'
  borderRadius?: string
  boxShadow?: string
  opacity?: number
  // Sizing & Spacing
  width?: string
  height?: string
  padding?: string
  margin?: string
  gap?: string
  justifyContent?: 'flex-start' | 'center' | 'flex-end' | 'space-between'
  alignItems?: 'flex-start' | 'center' | 'flex-end'
  // Image
  objectFit?: 'cover' | 'contain' | 'fill'
  objectPosition?: 'center' | 'top' | 'bottom' | 'left' | 'right'
  iconSize?: number
  // Visibility (optional visual elements only)
  hidden?: boolean
}

export type SectionOrderKey = 'search-filter' | 'vehicle-listing'
export type FooterColumnKey = 'brand-contact' | 'addresses' | 'social'

export interface LayoutConfig {
  sectionOrder: SectionOrderKey[]
  footerColumnOrder: FooterColumnKey[]
  headerAlignment: 'spread' | 'center' | 'left'
  elements: Partial<Record<ElementId, ElementStyleProps>>
  responsive: {
    tablet?: Partial<Record<ElementId, ElementStyleProps>>
    mobile?: Partial<Record<ElementId, ElementStyleProps>>
  }
  customText?: {
    listingHeading?: string
    footerAddressHeading?: string
    footerSocialHeading?: string
    requestButtonLabel?: string
  }
}

export interface WebsiteDesignConfig {
  version: 1
  layout: LayoutConfig
}

export const DEFAULT_LAYOUT_CONFIG: LayoutConfig = {
  sectionOrder: ['search-filter', 'vehicle-listing'],
  footerColumnOrder: ['brand-contact', 'addresses', 'social'],
  headerAlignment: 'spread',
  elements: {},
  responsive: {},
  customText: {},
}

export const DEFAULT_DESIGN_CONFIG: WebsiteDesignConfig = {
  version: 1,
  layout: DEFAULT_LAYOUT_CONFIG,
}
