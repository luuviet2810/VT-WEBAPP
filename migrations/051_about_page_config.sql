-- ============================================================================
-- VT AUTO — Migration 051: About Page Configuration (website_settings & white_label_sites)
-- Purpose:
--   - Store structured About page content JSONB per website without duplicating
--     hotline, office addresses, vehicle inventory, or images.
--   - Future-ready on white_label_sites while currently active only for vtauto (vtauto-v2).
-- Safety:
--   - Additive only, backward compatible. Does not drop/alter existing columns or RLS.
-- ============================================================================

BEGIN;

ALTER TABLE public.website_settings
  ADD COLUMN IF NOT EXISTS about_config JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.white_label_sites
  ADD COLUMN IF NOT EXISTS about_config JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'website_settings_about_config_object_check'
      AND conrelid = 'public.website_settings'::regclass
  ) THEN
    ALTER TABLE public.website_settings
      ADD CONSTRAINT website_settings_about_config_object_check
      CHECK (jsonb_typeof(about_config) = 'object');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'white_label_sites_about_config_object_check'
      AND conrelid = 'public.white_label_sites'::regclass
  ) THEN
    ALTER TABLE public.white_label_sites
      ADD CONSTRAINT white_label_sites_about_config_object_check
      CHECK (jsonb_typeof(about_config) = 'object');
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
