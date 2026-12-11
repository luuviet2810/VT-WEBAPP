-- ============================================================================
-- VT AUTO — Migration 044: Notification Hub Core (Giai đoạn N2.2)
-- Mục đích:
--   - Cấu hình Notification Hub toàn hệ thống & theo từng event (notification_settings)
--   - Hàng đợi Transactional Outbox + atomic worker claim/lease (notification_outbox)
--   - Nhật ký kết quả gửi Telegram đã lọc thông tin nhạy cảm (notification_deliveries)
-- An toàn:
--   - Chỉ bổ sung bảng mới, KHÔNG sửa đổi bảng hiện có (vehicles, tasks, users,
--     notifications, activity_logs, vehicle_requests, v.v.)
--   - Bật RLS và REVOKE toàn bộ quyền khỏi anon / authenticated / PUBLIC
--   - Tuyệt đối KHÔNG lưu Bot Token, JWT, ảnh/Base64 hoặc toàn bộ PII khách hàng
-- ============================================================================

BEGIN;

-- 1. Bảng cấu hình Notification Hub (singleton 1 dòng id = 1)
CREATE TABLE IF NOT EXISTS public.notification_settings (
  id                  INTEGER     PRIMARY KEY DEFAULT 1,
  enabled             BOOLEAN     NOT NULL DEFAULT true,
  silent_hours_enabled BOOLEAN    NOT NULL DEFAULT false,
  silent_start_hour   SMALLINT    NOT NULL DEFAULT 22
                                  CHECK (silent_start_hour >= 0 AND silent_start_hour <= 23),
  silent_end_hour     SMALLINT    NOT NULL DEFAULT 7
                                  CHECK (silent_end_hour >= 0 AND silent_end_hour <= 23),
  default_sound_mode  TEXT        NOT NULL DEFAULT 'normal'
                                  CHECK (default_sound_mode IN ('normal', 'silent', 'respect_quiet_hours')),
  timezone            TEXT        NOT NULL DEFAULT 'Asia/Seoul'
                                  CHECK (char_length(timezone) BETWEEN 1 AND 64),
  event_configs       JSONB       NOT NULL DEFAULT '{}'::jsonb
                                  CHECK (octet_length(event_configs::text) <= 16384),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT notification_settings_single_row CHECK (id = 1)
);

-- Seed cấu hình mặc định idempotent
INSERT INTO public.notification_settings (
  id, enabled, silent_hours_enabled, silent_start_hour, silent_end_hour,
  default_sound_mode, timezone, event_configs
) VALUES (
  1, true, false, 22, 7, 'normal', 'Asia/Seoul', '{}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 2. Bảng Transactional Outbox (chống gửi trùng & chịu lỗi restart/retry)
CREATE TABLE IF NOT EXISTS public.notification_outbox (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type      TEXT        NOT NULL
                              CHECK (event_type IN (
                                'vehicle.created',
                                'vehicle.deposited',
                                'vehicle.sold',
                                'vehicle.purchase_price_changed',
                                'vehicle.selling_price_changed',
                                'vehicle.deleted',
                                'customer_request.created',
                                'attendance.clock_in',
                                'attendance.clock_out',
                                'task.overdue',
                                'checksheet.completed',
                                'account.pending_approval',
                                'reminder.songnung_expiring',
                                'reminder.inspection_expiring',
                                'report.daily'
                              )),
  topic_key       TEXT        NOT NULL
                              CHECK (topic_key IN ('vehicles', 'customers', 'staff', 'reminders', 'reports')),
  entity_type     TEXT        NOT NULL CHECK (char_length(entity_type) BETWEEN 1 AND 60),
  entity_id       TEXT        NOT NULL CHECK (char_length(entity_id) BETWEEN 1 AND 120),
  payload         JSONB       NOT NULL DEFAULT '{}'::jsonb
                              CHECK (octet_length(payload::text) <= 8192),
  idempotency_key TEXT        NOT NULL UNIQUE
                              CHECK (char_length(idempotency_key) BETWEEN 8 AND 160),
  status          TEXT        NOT NULL DEFAULT 'pending'
                              CHECK (status IN ('pending', 'processing', 'sent', 'failed', 'uncertain', 'skipped')),
  attempt_count   INTEGER     NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts    INTEGER     NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 20),
  next_retry_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_by       TEXT        CHECK (locked_by IS NULL OR char_length(locked_by) <= 100),
  locked_until    TIMESTAMPTZ,
  last_error_code TEXT        CHECK (last_error_code IS NULL OR char_length(last_error_code) <= 120),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ
);

-- 3. Bảng lịch sử giao hàng Telegram (chỉ lưu dữ liệu tối giản, mã lỗi đã lọc nhạy cảm)
CREATE TABLE IF NOT EXISTS public.notification_deliveries (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_id            UUID        NOT NULL REFERENCES public.notification_outbox(id) ON DELETE CASCADE,
  event_type           TEXT        NOT NULL CHECK (char_length(event_type) BETWEEN 1 AND 80),
  topic_key            TEXT        NOT NULL
                                   CHECK (topic_key IN ('vehicles', 'customers', 'staff', 'reminders', 'reports')),
  telegram_topic_id    INTEGER     NOT NULL,
  attempt_number       INTEGER     NOT NULL CHECK (attempt_number >= 1),
  delivery_status      TEXT        NOT NULL
                                   CHECK (delivery_status IN ('sent', 'retry_scheduled', 'failed', 'uncertain', 'skipped')),
  telegram_message_id  BIGINT,
  silent_mode          BOOLEAN     NOT NULL DEFAULT false,
  http_status          INTEGER,
  sanitized_error_code TEXT        CHECK (sanitized_error_code IS NULL OR char_length(sanitized_error_code) <= 200),
  sent_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Index vừa đủ cho worker claim, lease recovery và retention 7 ngày
CREATE INDEX IF NOT EXISTS idx_notification_outbox_claimable
  ON public.notification_outbox (next_retry_at, created_at)
  WHERE status IN ('pending', 'processing');

CREATE INDEX IF NOT EXISTS idx_notification_outbox_retention
  ON public.notification_outbox (completed_at)
  WHERE status IN ('sent', 'skipped') AND completed_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notification_deliveries_outbox_attempt
  ON public.notification_deliveries (outbox_id, attempt_number DESC);

CREATE INDEX IF NOT EXISTS idx_notification_deliveries_sent_at
  ON public.notification_deliveries (sent_at);

-- 5. Trigger cập nhật updated_at
CREATE OR REPLACE FUNCTION public.set_notification_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notification_settings_updated_at ON public.notification_settings;
CREATE TRIGGER trg_notification_settings_updated_at
  BEFORE UPDATE ON public.notification_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_notification_updated_at();

DROP TRIGGER IF EXISTS trg_notification_outbox_updated_at ON public.notification_outbox;
CREATE TRIGGER trg_notification_outbox_updated_at
  BEFORE UPDATE ON public.notification_outbox
  FOR EACH ROW
  EXECUTE FUNCTION public.set_notification_updated_at();

-- 6. RLS & Database Grants an toàn (khóa toàn bộ khỏi anon / authenticated / PUBLIC)
ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.notification_settings FROM PUBLIC;
REVOKE ALL ON TABLE public.notification_outbox FROM PUBLIC;
REVOKE ALL ON TABLE public.notification_deliveries FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.notification_settings FROM anon;
    REVOKE ALL ON TABLE public.notification_outbox FROM anon;
    REVOKE ALL ON TABLE public.notification_deliveries FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.notification_settings FROM authenticated;
    REVOKE ALL ON TABLE public.notification_outbox FROM authenticated;
    REVOKE ALL ON TABLE public.notification_deliveries FROM authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE public.notification_settings TO service_role;
    GRANT ALL ON TABLE public.notification_outbox TO service_role;
    GRANT ALL ON TABLE public.notification_deliveries TO service_role;
  END IF;
END $$;

COMMIT;
