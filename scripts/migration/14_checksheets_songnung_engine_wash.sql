-- Non-destructive migration: add Song Nung location and Engine Wash check items to check_sheets
ALTER TABLE public.check_sheets
  ADD COLUMN IF NOT EXISTS song_nung_location text,
  ADD COLUMN IF NOT EXISTS needs_engine_wash text;
