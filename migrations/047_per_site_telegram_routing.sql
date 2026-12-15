-- ============================================================================
-- VT AUTO — Migration 047: Per-Website Telegram Vehicle Request Routing
-- Mục đích:
--   - Lưu cấu hình Telegram riêng tư (Admin-only) cho từng white_label_sites
--   - Lưu nguồn website (site_id) trên từng yêu cầu tìm xe (vehicle_requests)
-- An toàn:
--   - Additive only, tương thích ngược hoàn toàn với yêu cầu VT AUTO cũ (site_id NULL)
--   - Không làm thay đổi quyền RLS hiện có trên white_label_sites / vehicle_requests
-- ============================================================================

BEGIN;

-- 1. Cấu hình Telegram riêng cho từng website đối tác (chỉ Admin được xem/sửa)
ALTER TABLE public.white_label_sites
  ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS telegram_topic_id INTEGER NULL,
  ADD COLUMN IF NOT EXISTS telegram_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS telegram_copy_primary BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS telegram_confirmed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS telegram_last_status TEXT NULL,
  ADD COLUMN IF NOT EXISTS telegram_last_error TEXT NULL,
  ADD COLUMN IF NOT EXISTS telegram_last_tested_at TIMESTAMPTZ NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'white_label_sites_telegram_topic_chk'
  ) THEN
    ALTER TABLE public.white_label_sites
      ADD CONSTRAINT white_label_sites_telegram_topic_chk
      CHECK (telegram_topic_id IS NULL OR telegram_topic_id > 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'white_label_sites_telegram_status_chk'
  ) THEN
    ALTER TABLE public.white_label_sites
      ADD CONSTRAINT white_label_sites_telegram_status_chk
      CHECK (telegram_last_status IS NULL OR telegram_last_status IN ('untested', 'confirmed', 'failed'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'white_label_sites_telegram_confirmed_chk'
  ) THEN
    ALTER TABLE public.white_label_sites
      ADD CONSTRAINT white_label_sites_telegram_confirmed_chk
      CHECK (NOT telegram_enabled OR (telegram_chat_id IS NOT NULL AND telegram_confirmed_at IS NOT NULL));
  END IF;
END $$;

-- 2. Lưu nguồn website trên từng yêu cầu tìm xe (NULL = VT AUTO chính)
ALTER TABLE public.vehicle_requests
  ADD COLUMN IF NOT EXISTS site_id BIGINT NULL REFERENCES public.white_label_sites(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_vehicle_requests_site_id
  ON public.vehicle_requests (site_id, created_at DESC);

COMMIT;
