import type { CSSProperties } from 'react'
import {
  BUILDER_ELEMENT_IDS,
  DEFAULT_DESIGN_CONFIG,
  type BuilderDevice,
  type ElementId,
  type ElementStyleProps,
  type FooterColumnKey,
  type SectionOrderKey,
  type WebsiteDesignConfig,
} from '../types/builder'

const VALID_IDS = new Set<string>(BUILDER_ELEMENT_IDS)
const SECTION_KEYS: SectionOrderKey[] = ['search-filter', 'vehicle-listing']
const FOOTER_KEYS: FooterColumnKey[] = ['brand-contact', 'addresses', 'social']

function sanitizeOrder<T extends string>(input: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(input)) return [...allowed]
  const seen = new Set<T>()
  const result: T[] = []
  for (const item of input) {
    if (typeof item === 'string' && (allowed as readonly string[]).includes(item) && !seen.has(item as T)) {
      seen.add(item as T)
      result.push(item as T)
    }
  }
  for (const fallback of allowed) {
    if (!seen.has(fallback)) result.push(fallback)
  }
  return result
}

function sanitizeElementStyleMap(raw: unknown): Partial<Record<ElementId, ElementStyleProps>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result: Partial<Record<ElementId, ElementStyleProps>> = {}
  for (const [id, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_IDS.has(id) || !val || typeof val !== 'object' || Array.isArray(val)) continue
    const clean: ElementStyleProps = {}
    const src = val as Record<string, unknown>
    for (const key of [
      'fontFamily',
      'fontSize',
      'fontWeight',
      'color',
      'textAlign',
      'lineHeight',
      'letterSpacing',
      'textTransform',
      'backgroundColor',
      'backgroundGradient',
      'backgroundImage',
      'borderColor',
      'borderWidth',
      'borderStyle',
      'borderRadius',
      'boxShadow',
      'width',
      'height',
      'padding',
      'margin',
      'gap',
      'justifyContent',
      'alignItems',
      'objectFit',
      'objectPosition',
    ] as const) {
      if (typeof src[key] === 'string' && src[key].trim() !== '' && src[key].length <= 300) {
        ;(clean as Record<string, unknown>)[key] = src[key]
      }
    }
    if (typeof src.opacity === 'number' && Number.isFinite(src.opacity)) {
      clean.opacity = Math.max(0, Math.min(100, src.opacity))
    }
    if (typeof src.iconSize === 'number' && Number.isFinite(src.iconSize)) {
      clean.iconSize = Math.max(12, Math.min(48, src.iconSize))
    }
    if (typeof src.hidden === 'boolean') {
      clean.hidden = src.hidden
    }
    if (Object.keys(clean).length > 0) {
      result[id as ElementId] = clean
    }
  }
  return result
}

export function normalizeDesignConfig(raw: unknown): WebsiteDesignConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      version: 1,
      layout: {
        ...DEFAULT_DESIGN_CONFIG.layout,
        sectionOrder: [...DEFAULT_DESIGN_CONFIG.layout.sectionOrder],
        footerColumnOrder: [...DEFAULT_DESIGN_CONFIG.layout.footerColumnOrder],
        elements: {},
        responsive: {},
        customText: {},
      },
    }
  }
  const src = raw as Record<string, unknown>
  const layout = (src.layout && typeof src.layout === 'object' && !Array.isArray(src.layout)
    ? src.layout
    : {}) as Record<string, unknown>
  const responsive = (layout.responsive && typeof layout.responsive === 'object' && !Array.isArray(layout.responsive)
    ? layout.responsive
    : {}) as Record<string, unknown>
  const customTextSrc = (layout.customText && typeof layout.customText === 'object' && !Array.isArray(layout.customText)
    ? layout.customText
    : {}) as Record<string, unknown>

  const headerAlignment =
    layout.headerAlignment === 'center' || layout.headerAlignment === 'left'
      ? layout.headerAlignment
      : 'spread'

  const customText: NonNullable<WebsiteDesignConfig['layout']['customText']> = {}
  for (const key of ['listingHeading', 'footerAddressHeading', 'footerSocialHeading', 'requestButtonLabel'] as const) {
    if (typeof customTextSrc[key] === 'string') {
      customText[key] = customTextSrc[key].slice(0, 120)
    }
  }

  return {
    version: 1,
    layout: {
      sectionOrder: sanitizeOrder(layout.sectionOrder, SECTION_KEYS),
      footerColumnOrder: sanitizeOrder(layout.footerColumnOrder, FOOTER_KEYS),
      headerAlignment,
      elements: sanitizeElementStyleMap(layout.elements),
      responsive: {
        tablet: sanitizeElementStyleMap(responsive.tablet),
        mobile: sanitizeElementStyleMap(responsive.mobile),
      },
      customText,
    },
  }
}

export function resolveElementProps(
  config: WebsiteDesignConfig,
  id: ElementId,
  device: BuilderDevice,
): ElementStyleProps {
  const base = config.layout.elements[id] || {}
  if (device === 'desktop') return base
  if (device === 'tablet') {
    return { ...base, ...(config.layout.responsive.tablet?.[id] || {}) }
  }
  return {
    ...base,
    ...(config.layout.responsive.tablet?.[id] || {}),
    ...(config.layout.responsive.mobile?.[id] || {}),
  }
}

export function elementPropsToCss(props: ElementStyleProps): CSSProperties {
  const style: CSSProperties = {}
  if (props.fontFamily) style.fontFamily = props.fontFamily
  if (props.fontSize) style.fontSize = props.fontSize
  if (props.fontWeight) style.fontWeight = props.fontWeight
  if (props.color) style.color = props.color
  if (props.textAlign) style.textAlign = props.textAlign
  if (props.lineHeight) style.lineHeight = props.lineHeight
  if (props.letterSpacing) style.letterSpacing = props.letterSpacing
  if (props.textTransform) style.textTransform = props.textTransform
  if (props.backgroundColor) style.backgroundColor = props.backgroundColor
  if (props.backgroundGradient) style.backgroundImage = props.backgroundGradient
  if (props.backgroundImage) {
    style.backgroundImage = `url("${props.backgroundImage}")`
    style.backgroundSize = 'cover'
    style.backgroundPosition = 'center'
  }
  if (props.borderColor) style.borderColor = props.borderColor
  if (props.borderWidth) {
    style.borderWidth = props.borderWidth
    style.borderStyle = props.borderStyle || 'solid'
  } else if (props.borderStyle) {
    style.borderStyle = props.borderStyle
  }
  if (props.borderRadius) style.borderRadius = props.borderRadius
  if (props.boxShadow) style.boxShadow = props.boxShadow
  if (typeof props.opacity === 'number') style.opacity = props.opacity / 100
  if (props.width) style.width = props.width
  if (props.height) style.height = props.height
  if (props.padding) style.padding = props.padding
  if (props.margin) style.margin = props.margin
  if (props.gap) style.gap = props.gap
  if (props.justifyContent) style.justifyContent = props.justifyContent
  if (props.alignItems) style.alignItems = props.alignItems
  if (props.objectFit) style.objectFit = props.objectFit
  if (props.objectPosition) style.objectPosition = props.objectPosition
  if (props.hidden) style.display = 'none'
  return style
}

export function hasElementOverrides(config: WebsiteDesignConfig, id: ElementId): boolean {
  const base = config.layout.elements[id]
  const tab = config.layout.responsive.tablet?.[id]
  const mob = config.layout.responsive.mobile?.[id]
  return Boolean(
    (base && Object.keys(base).length > 0) ||
      (tab && Object.keys(tab).length > 0) ||
      (mob && Object.keys(mob).length > 0),
  )
}

export type PropertySource = 'custom' | 'inherited' | 'default'

export function getElementPropertySource(
  config: WebsiteDesignConfig,
  id: ElementId,
  prop: keyof ElementStyleProps,
  device: BuilderDevice,
): PropertySource {
  if (device === 'desktop') {
    return config.layout.elements[id]?.[prop] !== undefined ? 'custom' : 'default'
  }
  if (config.layout.responsive[device]?.[id]?.[prop] !== undefined) {
    return 'custom'
  }
  if (device === 'mobile' && config.layout.responsive.tablet?.[id]?.[prop] !== undefined) {
    return 'inherited'
  }
  if (config.layout.elements[id]?.[prop] !== undefined) {
    return 'inherited'
  }
  return 'default'
}
