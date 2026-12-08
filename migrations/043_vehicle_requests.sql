-- ============================================================================
-- VT AUTO — Migration 043: Customer Vehicle Requests, Logs & Rate Limit Buckets
-- Compatible with PostgreSQL 16/17+ (local/staging) and Supabase PostgreSQL.
-- Additive-only: does NOT modify vehicles, vehicles_import, tasks, users, etc.
-- ============================================================================

BEGIN;

-- 1. Enum trạng thái xử lý yêu cầu tìm xe
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'vehicle_request_status') THEN
    CREATE TYPE public.vehicle_request_status AS ENUM (
      'new',
      'contacted',
      'searching',
      'suggested',
      'won',
      'cancelled'
    );
  END IF;
END $$;

-- 2. Sequence sinh mã yêu cầu dễ đọc (VT-0001, VT-0002...)
CREATE SEQUENCE IF NOT EXISTS public.vehicle_request_code_seq
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

-- 3. Bảng chính: vehicle_requests (lưu gọn, không ảnh/Base64/raw JSON thừa)
CREATE TABLE IF NOT EXISTS public.vehicle_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code text NOT NULL UNIQUE
    DEFAULT ('VT-' || lpad(nextval('public.vehicle_request_code_seq')::text, 4, '0')),

  -- Trạng thái & phân công nội bộ (giữ assigned_to để mở rộng sau)
  status public.vehicle_request_status NOT NULL DEFAULT 'new',
  assigned_to uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  contacted_at timestamptz NULL,
  completed_at timestamptz NULL,

  -- Chống gửi trùng (Idempotency)
  idempotency_key text NOT NULL UNIQUE CHECK (char_length(idempotency_key) BETWEEN 16 AND 80),
  payload_hash char(64) NOT NULL,

  -- Nhu cầu tìm xe
  seat_preference text NULL CHECK (
    seat_preference IS NULL OR seat_preference IN ('4-5', '7', '9', '11-12', 'any')
  ),
  preferred_brands text[] NOT NULL DEFAULT '{}'::text[],
  preferred_models text[] NOT NULL DEFAULT '{}'::text[],
  custom_brand text NULL CHECK (custom_brand IS NULL OR char_length(custom_brand) <= 80),
  custom_model text NULL CHECK (custom_model IS NULL OR char_length(custom_model) <= 120),
  budget_min_krw bigint NOT NULL CHECK (budget_min_krw >= 0 AND budget_min_krw <= 100000000),
  budget_max_krw bigint NOT NULL CHECK (
    budget_max_krw >= 0
    AND budget_max_krw <= 100000000
    AND budget_min_krw <= budget_max_krw
  ),
  fuel_preferences text[] NOT NULL DEFAULT '{}'::text[],
  payment_method text NULL CHECK (
    payment_method IS NULL OR payment_method IN ('cash', 'installment', 'downpayment_installment')
  ),
  down_payment_krw bigint NULL CHECK (
    down_payment_krw IS NULL OR (down_payment_krw >= 0 AND down_payment_krw <= 100000000)
  ),
  customer_note text NULL CHECK (customer_note IS NULL OR char_length(customer_note) <= 500),

  -- Thông tin khách hàng (SĐT lưu TEXT để bảo toàn số 0 đầu)
  customer_name text NOT NULL CHECK (char_length(btrim(customer_name)) BETWEEN 1 AND 100),
  phone_raw text NOT NULL CHECK (char_length(phone_raw) BETWEEN 8 AND 30),
  phone_normalized text NOT NULL CHECK (phone_normalized ~ '^0[0-9]{8,10}$'),
  visa_type text NULL CHECK (
    visa_type IS NULL OR visa_type IN (
      'D-4', 'D-2', 'D-10', 'E-7', 'E-9', 'E-8', 'E-10', 'H-2',
      'F-1', 'F-2', 'F-3', 'F-4', 'F-5', 'F-6', 'G-1',
      'KR_CITIZEN', 'other', 'prefer_not_to_say'
    )
  ),
  custom_visa text NULL CHECK (custom_visa IS NULL OR char_length(custom_visa) <= 60),
  needs_cosigner boolean NOT NULL DEFAULT false,

  -- Đồng ý quyền riêng tư
  consent_given boolean NOT NULL CHECK (consent_given = true),
  consent_at timestamptz NOT NULL DEFAULT now(),
  privacy_policy_version text NOT NULL CHECK (char_length(privacy_policy_version) BETWEEN 1 AND 50),
  client_submitted_at timestamptz NULL,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_down_payment_requires_method CHECK (
    down_payment_krw IS NULL OR payment_method = 'downpayment_installment'
  ),
  CONSTRAINT chk_cosigner_or_visa CHECK (
    NOT (needs_cosigner = true AND visa_type IS NOT NULL)
  )
);

-- 4. Bảng lịch sử thay đổi trạng thái & ghi chú tư vấn (chỉ lưu delta, không sao chép PII)
CREATE TABLE IF NOT EXISTS public.vehicle_request_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.vehicle_requests(id) ON DELETE CASCADE,
  actor_user_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  actor_name text NULL CHECK (actor_name IS NULL OR char_length(actor_name) <= 100),
  action text NOT NULL CHECK (
    action IN ('created', 'status_change', 'assign_change', 'note')
  ),
  from_status public.vehicle_request_status NULL,
  to_status public.vehicle_request_status NULL,
  from_assigned_to uuid NULL,
  to_assigned_to uuid NULL,
  note text NULL CHECK (note IS NULL OR char_length(note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Bảng chống spam nguyên tử (bucket theo cửa sổ, tự dọn bản ghi hết hạn)
--    Không lưu IP thô — chỉ lưu ip_hash SHA-256 theo cửa sổ ngắn để tối ưu dung lượng.
CREATE TABLE IF NOT EXISTS public.public_rate_limits (
  bucket_key text NOT NULL,
  window_start timestamptz NOT NULL,
  hit_count integer NOT NULL DEFAULT 1 CHECK (hit_count >= 1),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (bucket_key, window_start)
);

-- 6. Index tối giản thực sự cần thiết (tiết kiệm dung lượng Supabase Free)
CREATE INDEX IF NOT EXISTS idx_vehicle_requests_created_at_desc
  ON public.vehicle_requests (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_vehicle_requests_status_created_at
  ON public.vehicle_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_vehicle_requests_phone_normalized
  ON public.vehicle_requests (phone_normalized);

CREATE INDEX IF NOT EXISTS idx_vehicle_requests_assigned_to
  ON public.vehicle_requests (assigned_to)
  WHERE assigned_to IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_vehicle_request_logs_request_created
  ON public.vehicle_request_logs (request_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_rate_limits_expires_at
  ON public.public_rate_limits (expires_at);

-- 7. Trigger tự cập nhật updated_at
CREATE OR REPLACE FUNCTION public.set_vehicle_requests_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vehicle_requests_updated_at ON public.vehicle_requests;
CREATE TRIGGER trg_vehicle_requests_updated_at
  BEFORE UPDATE ON public.vehicle_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_vehicle_requests_updated_at();

-- 8. RLS & Grants theo kiến trúc bảo mật hiện tại (tắt mọi truy cập từ anon/authenticated)
ALTER TABLE public.vehicle_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_request_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.vehicle_requests FROM PUBLIC;
REVOKE ALL ON TABLE public.vehicle_request_logs FROM PUBLIC;
REVOKE ALL ON TABLE public.public_rate_limits FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.vehicle_request_code_seq FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.vehicle_requests FROM anon;
    REVOKE ALL ON TABLE public.vehicle_request_logs FROM anon;
    REVOKE ALL ON TABLE public.public_rate_limits FROM anon;
    REVOKE ALL ON SEQUENCE public.vehicle_request_code_seq FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.vehicle_requests FROM authenticated;
    REVOKE ALL ON TABLE public.vehicle_request_logs FROM authenticated;
    REVOKE ALL ON TABLE public.public_rate_limits FROM authenticated;
    REVOKE ALL ON SEQUENCE public.vehicle_request_code_seq FROM authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE public.vehicle_requests TO service_role;
    GRANT ALL ON TABLE public.vehicle_request_logs TO service_role;
    GRANT ALL ON TABLE public.public_rate_limits TO service_role;
    GRANT USAGE, SELECT ON SEQUENCE public.vehicle_request_code_seq TO service_role;
  END IF;
END $$;

COMMIT;
