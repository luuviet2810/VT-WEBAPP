-- ============================================================================
-- VT AUTO — Rollback 051: About Page Configuration
-- Note: On routine app rollback, keep saved about_config intact.
-- ============================================================================

BEGIN;

ALTER TABLE public.white_label_sites
  DROP CONSTRAINT IF EXISTS white_label_sites_about_config_object_check;

ALTER TABLE public.white_label_sites
  DROP COLUMN IF EXISTS about_config;

ALTER TABLE public.website_settings
  DROP CONSTRAINT IF EXISTS website_settings_about_config_object_check;

ALTER TABLE public.website_settings
  DROP COLUMN IF EXISTS about_config;

COMMIT;

NOTIFY pgrst, 'reload schema';
