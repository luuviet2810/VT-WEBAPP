import { NextFunction, Request, Response } from 'express';
import { query } from '../database/index.js';
import { config } from '../config/index.js';
import { z } from 'zod';
import jwt from 'jsonwebtoken';

const text = (max: number) => z.string().max(max);
const webUrl = z.string().max(2048).refine(value => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch { return false; }
});
const brandingFields = {
  siteName: text(120), tagline: text(250), slogan: text(250),
  logoUrl: webUrl, faviconUrl: webUrl,
  primaryColor: z.string().regex(/^(?:#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|)$/),
  socialTitle: text(200), socialDescription: text(500), socialImageUrl: webUrl,
  address1: text(300), address2: text(300), phoneDisplay: text(80),
  phoneRaw: z.string().max(40).regex(/^(?:\+?[0-9 ()-]+|)$/),
  kakaoUrl: webUrl, zaloUrl: webUrl, tiktokUrl: webUrl, tiktokDisplay: text(120), facebookUrl: webUrl, messengerUrl: webUrl,
};
export const brandingSchema = z.object(brandingFields).partial().strict();

// Database rows may predate validation or be written outside the admin API.
export function publicBranding(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const result: Record<string, string> = {};
  for (const [key, schema] of Object.entries(brandingFields)) {
    const parsed = schema.safeParse(source[key]);
    if (parsed.success) result[key] = parsed.data;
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
}

declare global {
  namespace Express { interface Request { whiteLabelSite?: WhiteLabelSite } }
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

export async function findEnabledSite(origin: string): Promise<WhiteLabelSite | null> {
  const result = await query<WhiteLabelSite & import('pg').QueryResultRow>(
    'SELECT id, brand_key, origin, name, enabled, branding FROM white_label_sites WHERE origin = $1 AND enabled = true LIMIT 1', [origin],
  );
  return result.rows[0] || null;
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
