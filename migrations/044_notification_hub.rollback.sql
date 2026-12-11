-- ============================================================================
-- VT AUTO — Rollback cho Migration 044 (Notification Hub Core — Môi trường Test)
-- LƯU Ý: Chỉ chạy trên môi trường test hoặc trước khi đưa vào sử dụng thật.
-- ============================================================================

BEGIN;

DROP TRIGGER IF EXISTS trg_notification_outbox_updated_at ON public.notification_outbox;
DROP TRIGGER IF EXISTS trg_notification_settings_updated_at ON public.notification_settings;
DROP FUNCTION IF EXISTS public.set_notification_updated_at();

DROP TABLE IF EXISTS public.notification_deliveries;
DROP TABLE IF EXISTS public.notification_outbox;
DROP TABLE IF EXISTS public.notification_settings;

COMMIT;
