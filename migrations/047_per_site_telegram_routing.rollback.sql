BEGIN;

DROP INDEX IF EXISTS public.idx_vehicle_requests_site_id;
ALTER TABLE public.vehicle_requests DROP COLUMN IF EXISTS site_id;

ALTER TABLE public.white_label_sites
  DROP CONSTRAINT IF EXISTS white_label_sites_telegram_confirmed_chk,
  DROP CONSTRAINT IF EXISTS white_label_sites_telegram_status_chk,
  DROP CONSTRAINT IF EXISTS white_label_sites_telegram_topic_chk;

ALTER TABLE public.white_label_sites
  DROP COLUMN IF EXISTS telegram_last_tested_at,
  DROP COLUMN IF EXISTS telegram_last_error,
  DROP COLUMN IF EXISTS telegram_last_status,
  DROP COLUMN IF EXISTS telegram_confirmed_at,
  DROP COLUMN IF EXISTS telegram_copy_primary,
  DROP COLUMN IF EXISTS telegram_enabled,
  DROP COLUMN IF EXISTS telegram_topic_id,
  DROP COLUMN IF EXISTS telegram_chat_id;

COMMIT;
