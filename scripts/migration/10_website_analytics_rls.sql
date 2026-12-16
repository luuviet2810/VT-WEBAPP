-- Enable Row Level Security on website_analytics_events and lock down direct client access.
-- Backend vtauto-api connects via Postgres/service role and enforces site isolation & RBAC.

ALTER TABLE public.website_analytics_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.website_analytics_events FROM anon, authenticated;
