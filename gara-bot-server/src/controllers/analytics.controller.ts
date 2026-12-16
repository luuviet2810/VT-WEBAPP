import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { config } from '../config/index.js';
import { query } from '../database/index.js';
import { canonicalOrigin, isReservedPrimaryOrigin } from '../middleware/white-label.middleware.js';

const BOT_UA_RE =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|headless|playwright|puppeteer|lighthouse|curl|wget|python-requests|axios|node-fetch|postman/i;

const EVENT_TYPES = [
  'page_view',
  'vehicle_view',
  'upcoming_vehicle_view',
  'contact_hotline',
  'contact_facebook',
  'contact_tiktok',
  'contact_messenger',
  'contact_zalo',
  'request_form_open',
  'request_submit',
] as const;

const analyticsEventSchema = z
  .object({
    eventType: z.enum(EVENT_TYPES),
    sessionId: z.string().trim().min(8).max(80),
    visitorId: z.string().trim().min(8).max(80),
    pagePath: z.string().trim().max(240).optional().default('/'),
    vehicleId: z.string().trim().max(80).nullable().optional().default(null),
    referrerHost: z.string().trim().max(120).nullable().optional().default(null),
    utmSource: z.string().trim().max(80).nullable().optional().default(null),
    utmMedium: z.string().trim().max(80).nullable().optional().default(null),
    utmCampaign: z.string().trim().max(120).nullable().optional().default(null),
    deviceType: z.enum(['mobile', 'tablet', 'desktop']).optional().default('desktop'),
    siteAttributionToken: z.string().max(1024).optional(),
  })
  .strict();

const sessionRateMap = new Map<string, { count: number; resetAt: number }>();

function checkSessionRateLimit(sessionId: string): boolean {
  const now = Date.now();
  const entry = sessionRateMap.get(sessionId);
  if (!entry || now > entry.resetAt) {
    sessionRateMap.set(sessionId, { count: 1, resetAt: now + 60_000 });
    if (sessionRateMap.size > 5000) {
      for (const [k, v] of sessionRateMap.entries()) {
        if (now > v.resetAt) sessionRateMap.delete(k);
      }
    }
    return true;
  }
  if (entry.count >= 60) return false;
  entry.count += 1;
  return true;
}

function verifyAttributionToken(token: string): { siteId: string; origin: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    const secret = process.env.WHITE_LABEL_ATTRIBUTION_SECRET || config.jwt.secret || 'vt-attribution-secret';
    const expected = createHmac('sha256', secret).update(payloadB64).digest('base64url');
    const a = Buffer.from(sigB64);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || !payload.siteId || !payload.origin) return null;
    return { siteId: String(payload.siteId), origin: String(payload.origin) };
  } catch {
    return null;
  }
}

function isLocalhostOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '0.0.0.0';
  } catch {
    return false;
  }
}

async function resolvePublicSiteKey(
  req: Request,
  attributionToken?: string,
): Promise<{ siteKey: string; siteOrigin: string } | null> {
  const rawOrigin = req.get('Origin') || req.get('Referer') || '';
  const origin = canonicalOrigin(rawOrigin);

  if (origin && isLocalhostOrigin(origin)) {
    return null;
  }

  if (attributionToken) {
    const verified = verifyAttributionToken(attributionToken);
    if (verified) {
      const check = await query(
        `SELECT id, origin, enabled FROM white_label_sites WHERE id::text = $1 LIMIT 1`,
        [verified.siteId],
      );
      if (check.rows[0]?.enabled) {
        return { siteKey: String(check.rows[0].id), siteOrigin: String(check.rows[0].origin || verified.origin) };
      }
    }
  }

  if (!origin) return null;

  const siteRes = await query(
    `SELECT id, origin FROM white_label_sites WHERE origin = $1 AND enabled = true LIMIT 1`,
    [origin],
  );
  if (siteRes.rows[0]) {
    return { siteKey: String(siteRes.rows[0].id), siteOrigin: String(siteRes.rows[0].origin) };
  }

  const configuredPrimary = canonicalOrigin(process.env.PRIMARY_PUBLIC_ORIGIN || '');
  if (isReservedPrimaryOrigin(origin) || (configuredPrimary && origin === configuredPrimary)) {
    return { siteKey: 'vtauto', siteOrigin: origin };
  }

  return null;
}

/**
 * POST /api/public/analytics/event
 * Lightweight first-party analytics ingestion.
 */
export async function postPublicAnalyticsEvent(req: Request, res: Response) {
  try {
    const ua = String(req.get('User-Agent') || '');
    if (!ua || BOT_UA_RE.test(ua)) {
      return res.status(202).json({ ok: true, ignored: true });
    }

    const parsed = analyticsEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'invalid_analytics_event' });
    }
    const ev = parsed.data;

    if (!checkSessionRateLimit(ev.sessionId)) {
      return res.status(429).json({ ok: false, error: 'rate_limited' });
    }

    const resolved = await resolvePublicSiteKey(req, ev.siteAttributionToken);
    if (!resolved) {
      // Either localhost/dev (ignored) or unrecognized origin
      const rawOrigin = req.get('Origin') || req.get('Referer') || '';
      const origin = canonicalOrigin(rawOrigin);
      if (origin && isLocalhostOrigin(origin)) {
        return res.status(202).json({ ok: true, ignored: true });
      }
      return res.status(403).json({ ok: false, error: 'unrecognized_site' });
    }

    // Deduplicate rapid duplicate views caused by React re-renders (3-second window)
    if (ev.eventType === 'page_view' || ev.eventType === 'vehicle_view' || ev.eventType === 'upcoming_vehicle_view') {
      const dup = await query(
        `SELECT 1 FROM public.website_analytics_events
         WHERE site_key = $1
           AND session_id = $2
           AND event_type = $3
           AND page_path = $4
           AND COALESCE(vehicle_id, '') = COALESCE($5, '')
           AND created_at >= now() - interval '3 seconds'
         LIMIT 1`,
        [resolved.siteKey, ev.sessionId, ev.eventType, ev.pagePath, ev.vehicleId],
      );
      if (dup.rows.length > 0) {
        return res.status(202).json({ ok: true, deduplicated: true });
      }
    }

    await query(
      `INSERT INTO public.website_analytics_events
         (site_key, site_origin, event_type, session_id, visitor_id, page_path, vehicle_id, referrer_host, utm_source, utm_medium, utm_campaign, device_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        resolved.siteKey,
        resolved.siteOrigin,
        ev.eventType,
        ev.sessionId,
        ev.visitorId,
        ev.pagePath,
        ev.vehicleId,
        ev.referrerHost,
        ev.utmSource,
        ev.utmMedium,
        ev.utmCampaign,
        ev.deviceType,
      ],
    );

    // 180-day retention cleanup (1% probabilistic)
    if (Math.random() < 0.01) {
      void query(`DELETE FROM public.website_analytics_events WHERE created_at < now() - interval '180 days'`).catch(
        () => {},
      );
    }

    return res.status(202).json({ ok: true });
  } catch (err: any) {
    if (err?.code === '42P01') {
      return res.status(202).json({ ok: true, pendingMigration: true });
    }
    console.error('[Analytics] postPublicAnalyticsEvent error:', err?.message || err);
    return res.status(500).json({ ok: false, error: 'analytics_error' });
  }
}

const VALID_TIMEZONES = new Set(['Asia/Seoul', 'Asia/Ho_Chi_Minh', 'UTC']);

function parseDateRange(reqQuery: Request['query']): {
  preset: string;
  fromDate: string;
  toDate: string;
  tz: string;
} {
  const tzRaw = typeof reqQuery.tz === 'string' ? reqQuery.tz : 'Asia/Seoul';
  const tz = VALID_TIMEZONES.has(tzRaw) ? tzRaw : 'Asia/Seoul';

  const nowParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const todayStr = nowParts; // YYYY-MM-DD

  const addDays = (ymd: string, delta: number) => {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    return dt.toISOString().slice(0, 10);
  };

  const preset = typeof reqQuery.preset === 'string' ? reqQuery.preset : '7d';
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;

  if (preset === 'today') return { preset, fromDate: todayStr, toDate: todayStr, tz };
  if (preset === 'yesterday') {
    const y = addDays(todayStr, -1);
    return { preset, fromDate: y, toDate: y, tz };
  }
  if (preset === '30d') return { preset, fromDate: addDays(todayStr, -29), toDate: todayStr, tz };
  if (preset === '90d') return { preset, fromDate: addDays(todayStr, -89), toDate: todayStr, tz };
  if (preset === 'custom') {
    const fromQ = typeof reqQuery.from === 'string' && dateRe.test(reqQuery.from) ? reqQuery.from : addDays(todayStr, -6);
    const toQ = typeof reqQuery.to === 'string' && dateRe.test(reqQuery.to) ? reqQuery.to : todayStr;
    return fromQ <= toQ ? { preset, fromDate: fromQ, toDate: toQ, tz } : { preset, fromDate: toQ, toDate: fromQ, tz };
  }
  return { preset: '7d', fromDate: addDays(todayStr, -6), toDate: todayStr, tz };
}

export async function querySiteAnalyticsReport(opts: {
  siteKeys: string[] | null; // null = all sites
  preset?: string;
  from?: string;
  to?: string;
  tz?: string;
  includeComparison?: boolean;
}) {
  const { preset, fromDate, toDate, tz } = parseDateRange({
    preset: opts.preset,
    from: opts.from,
    to: opts.to,
    tz: opts.tz,
  });

  const siteFilterSql = opts.siteKeys ? `site_key = ANY($3)` : `TRUE`;
  const baseParams: any[] = [fromDate, toDate, ...(opts.siteKeys ? [opts.siteKeys] : [])];
  const dateCondSql = `(created_at AT TIME ZONE '${tz}')::date BETWEEN $1::date AND $2::date`;

  try {
    const [summaryRes, activeRes, startRes, trendsRes, sourcesRes, devicesRes, topVehiclesRes, hoursRes] =
      await Promise.all([
        query(
          `SELECT
             COUNT(*)::int AS total_events,
             COUNT(DISTINCT visitor_id)::int AS unique_visitors,
             COUNT(DISTINCT session_id)::int AS sessions,
             COUNT(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
             COUNT(*) FILTER (WHERE event_type = 'vehicle_view')::int AS vehicle_views,
             COUNT(*) FILTER (WHERE event_type = 'upcoming_vehicle_view')::int AS upcoming_vehicle_views,
             COUNT(*) FILTER (WHERE event_type = 'contact_hotline')::int AS contact_hotline,
             COUNT(*) FILTER (WHERE event_type = 'contact_facebook')::int AS contact_facebook,
             COUNT(*) FILTER (WHERE event_type = 'contact_tiktok')::int AS contact_tiktok,
             COUNT(*) FILTER (WHERE event_type = 'contact_messenger')::int AS contact_messenger,
             COUNT(*) FILTER (WHERE event_type = 'contact_zalo')::int AS contact_zalo,
             COUNT(*) FILTER (WHERE event_type = 'request_form_open')::int AS request_form_opens,
             COUNT(*) FILTER (WHERE event_type = 'request_submit')::int AS submitted_requests
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}`,
          baseParams,
        ),
        query(
          `SELECT COUNT(DISTINCT session_id)::int AS active_visitors
           FROM public.website_analytics_events
           WHERE created_at >= now() - interval '5 minutes'
             AND ${opts.siteKeys ? `site_key = ANY($1)` : `TRUE`}`,
          opts.siteKeys ? [opts.siteKeys] : [],
        ),
        query(
          `SELECT MIN(created_at) AS tracking_start_date
           FROM public.website_analytics_events
           WHERE ${opts.siteKeys ? `site_key = ANY($1)` : `TRUE`}`,
          opts.siteKeys ? [opts.siteKeys] : [],
        ),
        query(
          `SELECT
             to_char((created_at AT TIME ZONE '${tz}')::date, 'YYYY-MM-DD') AS day,
             COUNT(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
             COUNT(DISTINCT session_id)::int AS sessions,
             COUNT(DISTINCT visitor_id)::int AS unique_visitors,
             COUNT(*) FILTER (WHERE event_type = 'vehicle_view')::int AS vehicle_views,
             COUNT(*) FILTER (WHERE event_type LIKE 'contact_%')::int AS contact_clicks,
             COUNT(*) FILTER (WHERE event_type = 'request_submit')::int AS submitted_requests
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}
           GROUP BY 1
           ORDER BY 1 ASC`,
          baseParams,
        ),
        query(
          `SELECT
             COALESCE(NULLIF(utm_source, ''), NULLIF(referrer_host, ''), 'Trực tiếp (Direct)') AS source,
             COUNT(DISTINCT session_id)::int AS sessions,
             COUNT(*) FILTER (WHERE event_type = 'page_view')::int AS page_views
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}
           GROUP BY 1
           ORDER BY sessions DESC, page_views DESC
           LIMIT 10`,
          baseParams,
        ),
        query(
          `SELECT
             device_type,
             COUNT(DISTINCT session_id)::int AS sessions
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}
           GROUP BY device_type`,
          baseParams,
        ),
        query(
          `SELECT
             e.vehicle_id,
             COALESCE(v.model, 'Xe không xác định') AS model,
             v.brand,
             v.year,
             COUNT(*)::int AS views
           FROM public.website_analytics_events e
           LEFT JOIN public.vehicles v ON v.id::text = e.vehicle_id
           WHERE ${dateCondSql}
             AND ${opts.siteKeys ? `e.site_key = ANY($3)` : `TRUE`}
             AND e.event_type IN ('vehicle_view', 'upcoming_vehicle_view')
             AND e.vehicle_id IS NOT NULL
           GROUP BY e.vehicle_id, v.model, v.brand, v.year
           ORDER BY views DESC
           LIMIT 10`,
          baseParams,
        ),
        query(
          `SELECT
             EXTRACT(HOUR FROM (created_at AT TIME ZONE '${tz}'))::int AS hour,
             COUNT(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
             COUNT(DISTINCT session_id)::int AS sessions
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}
           GROUP BY 1
           ORDER BY 1 ASC`,
          baseParams,
        ),
      ]);

    const s = summaryRes.rows[0] || {};
    const sessions = Number(s.sessions || 0);
    const submittedRequests = Number(s.submitted_requests || 0);
    const requestFormOpens = Number(s.request_form_opens || 0);
    const contactBreakdown = {
      hotline: Number(s.contact_hotline || 0),
      facebook: Number(s.contact_facebook || 0),
      tiktok: Number(s.contact_tiktok || 0),
      messenger: Number(s.contact_messenger || 0),
      zalo: Number(s.contact_zalo || 0),
    };
    const contactClicks =
      contactBreakdown.hotline +
      contactBreakdown.facebook +
      contactBreakdown.tiktok +
      contactBreakdown.messenger +
      contactBreakdown.zalo;

    const deviceMap = { mobile: 0, tablet: 0, desktop: 0 };
    for (const row of devicesRes.rows) {
      const k = String(row.device_type) as keyof typeof deviceMap;
      if (k in deviceMap) deviceMap[k] = Number(row.sessions || 0);
    }

    let siteComparison: Array<{
      siteKey: string;
      siteName: string;
      sessions: number;
      pageViews: number;
      uniqueVisitors: number;
      contactClicks: number;
      submittedRequests: number;
      conversionRate: number;
    }> = [];

    if (opts.includeComparison) {
      const compRes = await query(
        `SELECT
           e.site_key,
           COALESCE(w.name, CASE WHEN e.site_key = 'vtauto' THEN 'VT AUTO (Web chính)' ELSE e.site_key END) AS site_name,
           COUNT(DISTINCT e.session_id)::int AS sessions,
           COUNT(*) FILTER (WHERE e.event_type = 'page_view')::int AS page_views,
           COUNT(DISTINCT e.visitor_id)::int AS unique_visitors,
           COUNT(*) FILTER (WHERE e.event_type LIKE 'contact_%')::int AS contact_clicks,
           COUNT(*) FILTER (WHERE e.event_type = 'request_submit')::int AS submitted_requests
         FROM public.website_analytics_events e
         LEFT JOIN public.white_label_sites w ON w.id::text = e.site_key
         WHERE (e.created_at AT TIME ZONE '${tz}')::date BETWEEN $1::date AND $2::date
         GROUP BY e.site_key, site_name
         ORDER BY sessions DESC`,
        [fromDate, toDate],
      );
      siteComparison = compRes.rows.map((r) => {
        const sess = Number(r.sessions || 0);
        const reqs = Number(r.submitted_requests || 0);
        return {
          siteKey: String(r.site_key),
          siteName: String(r.site_name),
          sessions: sess,
          pageViews: Number(r.page_views || 0),
          uniqueVisitors: Number(r.unique_visitors || 0),
          contactClicks: Number(r.contact_clicks || 0),
          submittedRequests: reqs,
          conversionRate: sess > 0 ? Number(((reqs / sess) * 100).toFixed(2)) : 0,
        };
      });
    }

    return {
      range: { preset, fromDate, toDate, tz },
      hasData: Number(s.total_events || 0) > 0,
      trackingStartDate: startRes.rows[0]?.tracking_start_date
        ? new Date(startRes.rows[0].tracking_start_date).toISOString()
        : null,
      retentionDays: 180,
      summary: {
        estimatedUniqueVisitors: Number(s.unique_visitors || 0),
        totalPageViews: Number(s.page_views || 0),
        sessions,
        estimatedActiveVisitors: Number(activeRes.rows[0]?.active_visitors || 0),
        vehicleDetailViews: Number(s.vehicle_views || 0),
        upcomingVehicleViews: Number(s.upcoming_vehicle_views || 0),
        contactClicks,
        contactBreakdown,
        requestFormOpens,
        submittedRequests,
        conversionRate: sessions > 0 ? Number(((submittedRequests / sessions) * 100).toFixed(2)) : 0,
        formCompletionRate: requestFormOpens > 0 ? Number(((submittedRequests / requestFormOpens) * 100).toFixed(2)) : 0,
      },
      trends: trendsRes.rows.map((r) => ({
        date: String(r.day),
        pageViews: Number(r.page_views || 0),
        sessions: Number(r.sessions || 0),
        uniqueVisitors: Number(r.unique_visitors || 0),
        vehicleViews: Number(r.vehicle_views || 0),
        contactClicks: Number(r.contact_clicks || 0),
        submittedRequests: Number(r.submitted_requests || 0),
      })),
      trafficSources: sourcesRes.rows.map((r) => ({
        source: String(r.source),
        sessions: Number(r.sessions || 0),
        pageViews: Number(r.page_views || 0),
      })),
      devices: deviceMap,
      topVehicles: topVehiclesRes.rows.map((r) => ({
        vehicleId: String(r.vehicle_id),
        model: String(r.model || ''),
        brand: r.brand ? String(r.brand) : null,
        year: r.year != null ? Number(r.year) : null,
        views: Number(r.views || 0),
      })),
      peakHours: hoursRes.rows.map((r) => ({
        hour: Number(r.hour),
        pageViews: Number(r.page_views || 0),
        sessions: Number(r.sessions || 0),
      })),
      siteComparison,
    };
  } catch (err: any) {
    if (err?.code === '42P01') {
      return {
        range: { preset, fromDate, toDate, tz },
        hasData: false,
        pendingMigration: true,
        trackingStartDate: null,
        retentionDays: 180,
        summary: {
          estimatedUniqueVisitors: 0,
          totalPageViews: 0,
          sessions: 0,
          estimatedActiveVisitors: 0,
          vehicleDetailViews: 0,
          upcomingVehicleViews: 0,
          contactClicks: 0,
          contactBreakdown: { hotline: 0, facebook: 0, tiktok: 0, messenger: 0, zalo: 0 },
          requestFormOpens: 0,
          submittedRequests: 0,
          conversionRate: 0,
          formCompletionRate: 0,
        },
        trends: [],
        trafficSources: [],
        devices: { mobile: 0, tablet: 0, desktop: 0 },
        topVehicles: [],
        peakHours: [],
        siteComparison: [],
      };
    }
    throw err;
  }
}
