-- Non-destructive migration: First-party privacy-conscious website analytics
-- Retention policy: Raw events retained for 180 days (pruned periodically via server-side cleanup).
-- No raw IP addresses, passwords, PII, or browser fingerprints are stored.

CREATE TABLE IF NOT EXISTS public.website_analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_key TEXT NOT NULL,
  site_origin TEXT NOT NULL,
  event_type TEXT NOT NULL,
  session_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  page_path TEXT NOT NULL DEFAULT '/',
  vehicle_id TEXT NULL,
  referrer_host TEXT NULL,
  utm_source TEXT NULL,
  utm_medium TEXT NULL,
  utm_campaign TEXT NULL,
  device_type TEXT NOT NULL DEFAULT 'desktop',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wae_site_created
  ON public.website_analytics_events (site_key, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wae_site_type_created
  ON public.website_analytics_events (site_key, event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wae_site_session_created
  ON public.website_analytics_events (site_key, session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wae_created_at
  ON public.website_analytics_events (created_at);
