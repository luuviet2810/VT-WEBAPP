-- ============================================================================
-- VT AUTO — Rollback 049: Homepage Banner (website_settings)
-- WARNING: Only use if reverting Migration 049 cleanly. On routine app
-- rollback, keep existing columns and data intact.
-- ============================================================================

BEGIN;

ALTER TABLE public.website_settings
  DROP CONSTRAINT IF EXISTS website_settings_banner_images_check;

ALTER TABLE public.website_settings
  DROP COLUMN IF EXISTS banner_images;

ALTER TABLE public.website_settings
  DROP COLUMN IF EXISTS banner_enabled;

COMMIT;

NOTIFY pgrst, 'reload schema';
