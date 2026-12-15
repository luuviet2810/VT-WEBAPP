-- Rollback for Migration 045: White-Label Partner Sites
-- Only run after reverting application code that queries public.white_label_sites.

BEGIN;

DROP TRIGGER IF EXISTS trg_white_label_sites_updated_at ON public.white_label_sites;
DROP FUNCTION IF EXISTS public.set_white_label_sites_updated_at();
DROP TABLE IF EXISTS public.white_label_sites;

COMMIT;
