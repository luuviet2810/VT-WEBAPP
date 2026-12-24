-- Non-destructive migration: persist the engine-wash status synchronized with the engine-wash task.
ALTER TABLE public.check_sheets
  ADD COLUMN IF NOT EXISTS engine_wash_status text;
