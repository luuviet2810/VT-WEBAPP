-- Add only nullable fields. No legacy answers or completed tasks are rewritten.
-- Apply on Supabase PostgreSQL before deploying the rebuilt vtauto-api.
BEGIN;
ALTER TABLE public.check_sheets
  ADD COLUMN IF NOT EXISTS engine_wash_location text CHECK (engine_wash_location IN ('couple', 'upstairs')),
  ADD COLUMN IF NOT EXISTS needs_window_tint text CHECK (needs_window_tint IN ('yes', 'no'));
COMMIT;
