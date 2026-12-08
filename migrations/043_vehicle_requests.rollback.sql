-- ============================================================================
-- VT AUTO — Rollback Plan cho Migration 043
-- LƯU Ý AN TOÀN: Không chạy lên production nếu đã phát sinh dữ liệu khách hàng thật
-- mà chưa xuất/sao lưu đầy đủ!
-- ============================================================================

BEGIN;

DROP TRIGGER IF EXISTS trg_vehicle_requests_updated_at ON public.vehicle_requests;
DROP FUNCTION IF EXISTS public.set_vehicle_requests_updated_at();
DROP TABLE IF EXISTS public.vehicle_request_logs;
DROP TABLE IF EXISTS public.vehicle_requests;
DROP TABLE IF EXISTS public.public_rate_limits;
DROP SEQUENCE IF EXISTS public.vehicle_request_code_seq;
DROP TYPE IF EXISTS public.vehicle_request_status;

COMMIT;
