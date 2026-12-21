-- ============================================================================
-- VT AUTO — Migration 050: UI Version Registry & Per-Site UI Management
-- Purpose:
--   - Separate UI presentation versions from shared vehicle & image data.
--   - Set primary VT AUTO (website_settings) to 'vtauto-v2' (Mobile-first V2).
--   - Keep T-AUTO ('tauto-v1') and all existing partner sites ('v1') on V1,
--     with auto_update_ui defaulted to false.
--   - Support previous_ui_version for safe 1-click rollback without data loss.
-- Safety:
--   - Additive only; zero changes to vehicles, vehicle_images, views, or RLS.
-- ============================================================================

BEGIN;

-- 1. Primary VT AUTO settings (website_settings)
ALTER TABLE public.website_settings
  ADD COLUMN IF NOT EXISTS site_code TEXT NOT NULL DEFAULT 'vtauto';

ALTER TABLE public.website_settings
  ADD COLUMN IF NOT EXISTS ui_version TEXT NOT NULL DEFAULT 'vtauto-v2';

ALTER TABLE public.website_settings
  ADD COLUMN IF NOT EXISTS previous_ui_version TEXT DEFAULT 'vtauto-v1';

ALTER TABLE public.website_settings
  ADD COLUMN IF NOT EXISTS auto_update_ui BOOLEAN NOT NULL DEFAULT false;

UPDATE public.website_settings
SET
  site_code = COALESCE(NULLIF(trim(site_code), ''), 'vtauto'),
  ui_version = COALESCE(NULLIF(trim(ui_version), ''), 'vtauto-v2'),
  previous_ui_version = COALESCE(previous_ui_version, 'vtauto-v1')
WHERE id = 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'website_settings_ui_version_check'
      AND conrelid = 'public.website_settings'::regclass
  ) THEN
    ALTER TABLE public.website_settings
      ADD CONSTRAINT website_settings_ui_version_check
      CHECK (
        ui_version ~ '^[a-z0-9][a-z0-9-]{1,48}$'
        AND (previous_ui_version IS NULL OR previous_ui_version ~ '^[a-z0-9][a-z0-9-]{1,48}$')
      );
  END IF;
END $$;

-- 2. Partner white-label sites (white_label_sites)
ALTER TABLE public.white_label_sites
  ADD COLUMN IF NOT EXISTS ui_version TEXT NOT NULL DEFAULT 'v1';

ALTER TABLE public.white_label_sites
  ADD COLUMN IF NOT EXISTS previous_ui_version TEXT;

ALTER TABLE public.white_label_sites
  ADD COLUMN IF NOT EXISTS auto_update_ui BOOLEAN NOT NULL DEFAULT false;

UPDATE public.white_label_sites
SET ui_version = CASE
  WHEN brand_key = 't_auto' THEN 'tauto-v1'
  ELSE 'v1'
END
WHERE ui_version IS NULL OR ui_version = 'v1';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'white_label_sites_ui_version_check'
      AND conrelid = 'public.white_label_sites'::regclass
  ) THEN
    ALTER TABLE public.white_label_sites
      ADD CONSTRAINT white_label_sites_ui_version_check
      CHECK (
        ui_version ~ '^[a-z0-9][a-z0-9-]{1,48}$'
        AND (previous_ui_version IS NULL OR previous_ui_version ~ '^[a-z0-9][a-z0-9-]{1,48}$')
      );
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
