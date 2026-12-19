-- ============================================================================
-- VT AUTO — Migration 049: Homepage Banner (website_settings)
-- Purpose:
--   - Persist homepage banner enabled toggle & ordered image list (max 10) for
--     primary VT AUTO Public Web in website_settings.
--   - Partner white-label sites store bannerEnabled & bannerImages inside
--     white_label_sites.branding JSONB (validated by API schema <= 10 images).
-- Safety:
--   - Additive only; preserves existing settings, branding, vehicles, and RLS.
-- ============================================================================

BEGIN;

ALTER TABLE public.website_settings
  ADD COLUMN IF NOT EXISTS banner_enabled BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.website_settings
  ADD COLUMN IF NOT EXISTS banner_images JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'website_settings_banner_images_check'
      AND conrelid = 'public.website_settings'::regclass
  ) THEN
    ALTER TABLE public.website_settings
      ADD CONSTRAINT website_settings_banner_images_check
      CHECK (
        jsonb_typeof(banner_images) = 'array'
        AND jsonb_array_length(banner_images) <= 10
      );
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
