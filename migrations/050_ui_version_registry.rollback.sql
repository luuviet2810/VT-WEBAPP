-- ============================================================================
-- VT AUTO — Rollback 050: UI Version Registry & Per-Site UI Management
-- NOTE: On routine app rollback, keep columns intact to preserve UI selection.
-- ============================================================================

BEGIN;

ALTER TABLE public.white_label_sites
  DROP CONSTRAINT IF EXISTS white_label_sites_ui_version_check;

ALTER TABLE public.white_label_sites
  DROP COLUMN IF EXISTS auto_update_ui,
  DROP COLUMN IF EXISTS previous_ui_version,
  DROP COLUMN IF EXISTS ui_version;

ALTER TABLE public.website_settings
  DROP CONSTRAINT IF EXISTS website_settings_ui_version_check;

ALTER TABLE public.website_settings
  DROP COLUMN IF EXISTS auto_update_ui,
  DROP COLUMN IF EXISTS previous_ui_version,
  DROP COLUMN IF EXISTS ui_version,
  DROP COLUMN IF EXISTS site_code;

COMMIT;

NOTIFY pgrst, 'reload schema';
