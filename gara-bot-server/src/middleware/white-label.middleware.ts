import { NextFunction, Request, Response } from 'express';
import { query } from '../database/index.js';
import { aboutPageConfigSchema } from '../utils/aboutConfig.js';
import { config } from '../config/index.js';
import { z } from 'zod';
import jwt from 'jsonwebtoken';

export const MAX_BANNER_IMAGES = 10;
const BANNER_ASSET_PATH_RE =
  /^\/api\/branding-assets\/(?:site-[1-9]\d{0,17}|draft)\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:png|jpg|webp)$/;

export function isSafeBannerImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (BANNER_ASSET_PATH_RE.test(trimmed)) return true;
  try {
    const url = new URL(trimmed);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch {
    return false;
  }
}

const text = (max: number) => z.string().max(max);
const webUrl = z.string().max(2048).refine(value => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch { return false; }
});
const bannerImageUrl = z.string().trim().min(1).max(2048).refine(isSafeBannerImageUrl, {
  message: 'Đường dẫn ảnh banner không hợp lệ.',
});
const hexColor = z.string().regex(/^(?:#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|)$/);
const elementIdEnum = z.enum([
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
]);
const safeCssProp = z.string().max(120).refine((v) => !/[<>;{}]|javascript:|expression\(/i.test(v));
const elementStyleSchema = z.object({
  fontFamily: safeCssProp.optional(),
  fontSize: safeCssProp.optional(),
  fontWeight: safeCssProp.optional(),
  color: hexColor.optional(),
  textAlign: z.enum(['left', 'center', 'right']).optional(),
  lineHeight: safeCssProp.optional(),
  letterSpacing: safeCssProp.optional(),
  textTransform: z.enum(['none', 'uppercase', 'capitalize']).optional(),
  backgroundColor: hexColor.optional(),
  backgroundGradient: z.string().max(300).refine((v) => !/[<>;{}]|javascript:|expression\(/i.test(v)).optional(),
  backgroundImage: webUrl.optional(),
  borderColor: hexColor.optional(),
  borderWidth: safeCssProp.optional(),
  borderStyle: z.enum(['solid', 'dashed', 'none']).optional(),
  borderRadius: safeCssProp.optional(),
  boxShadow: safeCssProp.optional(),
  opacity: z.number().min(0).max(100).optional(),
  width: safeCssProp.optional(),
  height: safeCssProp.optional(),
  padding: safeCssProp.optional(),
  margin: safeCssProp.optional(),
  gap: safeCssProp.optional(),
  justifyContent: z.enum(['flex-start', 'center', 'flex-end', 'space-between']).optional(),
  alignItems: z.enum(['flex-start', 'center', 'flex-end']).optional(),
  objectFit: z.enum(['cover', 'contain', 'fill']).optional(),
  objectPosition: z.enum(['center', 'top', 'bottom', 'left', 'right']).optional(),
  iconSize: z.number().min(12).max(48).optional(),
  hidden: z.boolean().optional(),
}).strict();
const elementStyleMapSchema = z.partialRecord(elementIdEnum, elementStyleSchema);
const designConfigSchema = z.object({
  version: z.literal(1),
  layout: z.object({
    sectionOrder: z.array(z.enum(['search-filter', 'vehicle-listing'])).max(2),
    footerColumnOrder: z.array(z.enum(['brand-contact', 'addresses', 'social'])).max(3),
    headerAlignment: z.enum(['spread', 'center', 'left']),
    elements: elementStyleMapSchema,
    responsive: z.object({
      tablet: elementStyleMapSchema.optional(),
      mobile: elementStyleMapSchema.optional(),
    }).strict(),
    customText: z.object({
      listingHeading: text(120).optional(),
      footerAddressHeading: text(120).optional(),
      footerSocialHeading: text(120).optional(),
      requestButtonLabel: text(120).optional(),
    }).strict().optional(),
  }).strict(),
}).strict();

const brandingFields = {
  siteName: text(120), tagline: text(250), slogan: text(250),
  logoUrl: webUrl, logoHeight: z.number().min(20).max(120).optional(), faviconUrl: webUrl,
  primaryColor: hexColor,
  themePreset: z.enum([
    'default',
    'neon-sport',
    'classic-navy',
    'royal-blue',
    'ocean-teal',
    'forest-green',
    'burgundy',
    'graphite',
    'royal-purple',
    'copper-brown',
    'sport-red',
    'midnight-gold',
  ]).optional(),
  themeSecondaryColor: hexColor.optional(),
  themeAccentColor: hexColor.optional(),
  themeSoftSurface: hexColor.optional(),
  themePageBackground: hexColor.optional(),
  themeFooterBackground: hexColor.optional(),
  themeTextColor: hexColor.optional(),
  themeGradient: z.string().max(300).optional(),
  bgDesktopUrl: webUrl.optional(),
  bgMobileUrl: webUrl.optional(),
  bgHeaderUrl: webUrl.optional(),
  bgFooterUrl: webUrl.optional(),
  bgOpacity: z.number().min(0).max(100).optional(),
  bgSize: z.enum(['cover', 'contain', 'auto']).optional(),
  bgPosition: z.enum(['center', 'top', 'bottom', 'left', 'right']).optional(),
  bgOverlayColor: hexColor.optional(),
  bgOverlayOpacity: z.number().min(0).max(95).optional(),
  bgBlur: z.number().min(0).max(16).optional(),
  bgAttachment: z.enum(['scroll', 'fixed']).optional(),
  bgHeaderOpacity: z.number().min(0).max(100).optional(),
  bgFooterOpacity: z.number().min(0).max(100).optional(),
  designConfig: designConfigSchema.optional(),
  socialTitle: text(200), socialDescription: text(500), socialImageUrl: webUrl,
  address1: text(300), address2: text(300), phoneDisplay: text(80),
  phoneRaw: z.string().max(40).regex(/^(?:\+?[0-9 ()-]+|)$/),
  kakaoUrl: webUrl, zaloUrl: webUrl, tiktokUrl: webUrl, tiktokDisplay: text(120), facebookUrl: webUrl, messengerUrl: webUrl,
  bannerEnabled: z.boolean().optional(),
  bannerImages: z.array(bannerImageUrl).max(MAX_BANNER_IMAGES, 'Tối đa 10 ảnh banner trang chủ.').optional(),
  aboutConfig: aboutPageConfigSchema.optional(),
};
export const brandingSchema = z.object(brandingFields).partial().strict();

export const concurrencyMetadataSchema = z
  .object({
    baseUpdatedAt: z.string().max(64).nullable().optional(),
    baseBranding: z.record(z.string(), z.unknown()).nullable().optional(),
    baseName: z.string().max(120).nullable().optional(),
    forceOverwrite: z.boolean().optional(),
  })
  .strict();

// Database rows may predate validation or be written outside the admin API.
export function publicBranding(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(brandingFields)) {
    const parsed = schema.safeParse(source[key]);
    if (parsed.success && parsed.data !== undefined) {
      result[key] = parsed.data;
    } else if (key === 'bannerImages' && Array.isArray(source.bannerImages)) {
      result.bannerImages = source.bannerImages
        .filter((item): item is string => isSafeBannerImageUrl(item))
        .slice(0, MAX_BANNER_IMAGES);
    }
  }
  return result;
}

export interface WhiteLabelSite {
  id: string;
  brand_key: string;
  origin: string | null;
  name: string;
  enabled: boolean;
  branding: Record<string, unknown>;
  ui_version?: string | null;
  previous_ui_version?: string | null;
  auto_update_ui?: boolean;
}

export interface VehicleRequestSiteContext {
  id: string;
  brandKey: string;
  name: string;
  origin: string;
}

declare global {
  namespace Express {
    interface Request {
      whiteLabelSite?: WhiteLabelSite;
      vehicleRequestSite?: VehicleRequestSiteContext | null;
    }
  }
}

// Require a canonical serialized HTTP origin, with no path, credentials, or wildcard.
export function canonicalOrigin(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !url.hostname.includes('*') && url.origin === value
      ? value : null;
  } catch { return null; }
}

export function originCandidates(origin: string): string[] {
  const normalized = canonicalOrigin(origin);
  if (!normalized) return [];
  const candidates = [normalized];
  try {
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase();
    const isLocalOrIp = host === 'localhost' || /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(':');
    if (!isLocalOrIp) {
      const altHost = host.startsWith('www.') ? host.slice(4) : `www.${host}`;
      url.hostname = altHost;
      const altOrigin = canonicalOrigin(url.origin);
      if (altOrigin && !candidates.includes(altOrigin)) {
        candidates.push(altOrigin);
      }
    }
  } catch {
    // ignore
  }
  return candidates;
}

export async function findEnabledSite(origin: string): Promise<WhiteLabelSite | null> {
  const candidates = originCandidates(origin);
  if (!candidates.length) return null;
  const result = await query<WhiteLabelSite & import('pg').QueryResultRow>(
    'SELECT id, brand_key, origin, name, enabled, branding, ui_version, previous_ui_version, auto_update_ui FROM white_label_sites WHERE origin = ANY($1::text[]) AND enabled = true ORDER BY (origin = $2) DESC LIMIT 1',
    [candidates, candidates[0]],
  );
  return result.rows[0] || null;
}

export function isReservedPrimaryOrigin(origin: string): boolean {
  const candidates = originCandidates(origin);
  if (!candidates.length) return false;
  const reserved = new Set<string>();
  for (const raw of [
    ...DEFAULT_LEGACY_ORIGINS,
    config.cors.frontendUrl,
    process.env.VT_LEGACY_PUBLIC_ORIGIN,
    process.env.VITE_LEGACY_PUBLIC_ORIGIN,
  ]) {
    const c = canonicalOrigin(raw);
    if (c) {
      for (const item of originCandidates(c)) reserved.add(item);
    }
  }
  return candidates.some((c) => reserved.has(c));
}

export async function findConflictingSiteByOrigin(
  origin: string,
  excludeSiteId?: string,
): Promise<{ id: string; name: string; origin: string } | null> {
  const candidates = originCandidates(origin);
  if (!candidates.length) return null;
  const res = await query<{ id: string; name: string; origin: string }>(
    excludeSiteId
      ? 'SELECT id, name, origin FROM public.white_label_sites WHERE origin = ANY($1::text[]) AND id <> $2 LIMIT 1'
      : 'SELECT id, name, origin FROM public.white_label_sites WHERE origin = ANY($1::text[]) LIMIT 1',
    excludeSiteId ? [candidates, excludeSiteId] : [candidates],
  );
  return res.rows[0] || null;
}

// Origin is a routing/browser policy signal, not proof of a caller's identity.
export async function requirePublicSite(req: Request, res: Response, next: NextFunction) {
  res.vary('Origin');
  res.setHeader('Cache-Control', 'no-store');
  // Same-origin browser GETs often omit Origin. This selector only chooses
  // explicitly public branding, never authorizes access or mutation. The
  // customer app separately checks that the returned origin matches its own.
  const origin = canonicalOrigin(req.get('Origin') ?? req.query?.origin);
  if (!origin) return res.status(403).json({ ok: false, error: 'unknown_origin' });
  try {
    const site = await findEnabledSite(origin);
    if (!site) return res.status(403).json({ ok: false, error: 'unknown_origin' });
    req.whiteLabelSite = site;
    return next();
  } catch {
    return res.status(503).json({ ok: false, error: 'site_unavailable' });
  }
}

// Decoding is used only to deny preview-scoped tokens, never to authorize a write.
// A caller that omits its credential remains indistinguishable from a legacy caller.
export function rejectPreviewCredentials(req: Request, res: Response, next: NextFunction) {
  const match = /^\s*Bearer\s+(\S+)\s*$/i.exec(req.get('Authorization') || '');
  const payload = match && jwt.decode(match[1]);
  if (payload && typeof payload !== 'string' && payload.scope === 'white-label-preview') {
    return res.status(403).json({ ok: false, error: 'preview_write_forbidden' });
  }
  return next();
}

const DEFAULT_LEGACY_ORIGINS = [
  'https://dxehan.click',
  'https://www.dxehan.click',
  'https://vtautocustomer.vercel.app',
  'https://admin-vtauto.vercel.app',
];

export function isAllowedLegacyRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return true;
  const normalized = canonicalOrigin(originHeader);
  if (!normalized) return false;
  const allowed = new Set<string>(DEFAULT_LEGACY_ORIGINS);
  for (const candidate of [
    config.cors.frontendUrl,
    process.env.VT_LEGACY_PUBLIC_ORIGIN,
    process.env.VITE_LEGACY_PUBLIC_ORIGIN,
  ]) {
    const c = canonicalOrigin(candidate);
    if (c) allowed.add(c);
  }
  if (allowed.has(normalized)) return true;
  if (config.env !== 'production') {
    try {
      const u = new URL(normalized);
      if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    } catch {
      return false;
    }
  }
  return false;
}

// Prevent partner or preview browser origins from submitting into VT AUTO's vehicle_requests.
export function requireLegacyVehicleRequestOrigin(req: Request, res: Response, next: NextFunction) {
  const originHeader = req.get('Origin');
  if (!isAllowedLegacyRequestOrigin(originHeader)) {
    return res.status(403).json({ ok: false, error: 'vehicle_requests_origin_forbidden' });
  }
  return next();
}

export interface SiteAttributionPayload {
  purpose: 'public-site-attribution';
  siteId: string;
  brandKey: string;
  origin: string;
}

export function signSiteAttributionToken(site: WhiteLabelSite): string {
  if (!site.origin) {
    throw new Error('Cannot sign attribution token for site without origin');
  }
  const payload: SiteAttributionPayload = {
    purpose: 'public-site-attribution',
    siteId: String(site.id),
    brandKey: site.brand_key,
    origin: site.origin,
  };
  return jwt.sign(payload, config.jwt.secret, {
    algorithm: 'HS256',
    expiresIn: '6h',
  });
}

export function verifySiteAttributionToken(token: string): SiteAttributionPayload | null {
  try {
    const decoded = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });
    if (
      !decoded ||
      typeof decoded === 'string' ||
      decoded.purpose !== 'public-site-attribution' ||
      typeof decoded.siteId !== 'string' ||
      typeof decoded.brandKey !== 'string' ||
      typeof decoded.origin !== 'string'
    ) {
      return null;
    }
    const origin = canonicalOrigin(decoded.origin);
    if (!origin || !/^[1-9]\d{0,17}$/.test(decoded.siteId)) {
      return null;
    }
    return {
      purpose: 'public-site-attribution',
      siteId: decoded.siteId,
      brandKey: decoded.brandKey,
      origin,
    };
  } catch {
    return null;
  }
}

// Resolve vehicle request website attribution strictly from server-signed token + origin consistency,
// or from VT AUTO's legacy origin allowlist. Never trusts client-supplied site IDs or chat IDs.
export async function resolveVehicleRequestSite(req: Request, res: Response, next: NextFunction) {
  const attributionHeader = (req.get('X-Site-Attribution') || '').trim();
  const originHeader = req.get('Origin');

  if (attributionHeader) {
    const attribution = verifySiteAttributionToken(attributionHeader);
    if (!attribution) {
      return res.status(403).json({ ok: false, error: 'invalid_site_attribution' });
    }
    if (originHeader !== undefined) {
      const normalizedOrigin = canonicalOrigin(originHeader);
      if (!normalizedOrigin || normalizedOrigin !== attribution.origin) {
        return res.status(403).json({ ok: false, error: 'origin_mismatch' });
      }
    }
    try {
      const candidates = originCandidates(attribution.origin);
      const result = await query<{
        id: string;
        brand_key: string;
        origin: string | null;
        name: string;
      }>(
        `SELECT id, brand_key, origin, name
         FROM public.white_label_sites
         WHERE id = $1 AND enabled = true AND origin = ANY($2::text[])
         LIMIT 1`,
        [attribution.siteId, candidates],
      );
      const site = result.rows[0];
      if (!site || !site.origin) {
        return res.status(403).json({ ok: false, error: 'site_not_active' });
      }
      req.vehicleRequestSite = {
        id: String(site.id),
        brandKey: site.brand_key,
        name: site.name,
        origin: site.origin,
      };
      return next();
    } catch {
      return res.status(503).json({ ok: false, error: 'site_unavailable' });
    }
  }

  if (!isAllowedLegacyRequestOrigin(originHeader)) {
    return res.status(403).json({ ok: false, error: 'vehicle_requests_origin_forbidden' });
  }
  req.vehicleRequestSite = null;
  return next();
}

