# VT AUTO — Stage 4 Cutover Runbook & Rollback Plan

**Branch:** `migration/supabase-postgresql`  
**Target Supabase:** `yagemqvxkgowmjemzxzo` (PostgreSQL 17.12, Data API = OFF)  
**Backend Host:** Render (`vt-webapp`)  
**Frontend Host:** Vercel (`admin-vtauto`, `vtautocustomer`)  
**Storage:** Cloudflare R2 (unchanged)

---

## 1. Biến môi trường cần cập nhật trên Render khi Cutover

Chỉ cập nhật khi bắt đầu cửa sổ Cutover (không đổi trong giai đoạn chuẩn bị):

| Biến môi trường | Giá trị / Định dạng trên Render | Ghi chú |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres.yagemqvxkgowmjemzxzo:<ENCODED_PASSWORD>@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres` | Supavisor Session Pooler (`:5432`). Nếu mật khẩu có `@` phải URL-encode thành `%40`. |
| `DB_SSL_CA` | `certs/prod-ca-2021.crt` | Đã có sẵn tại cả `certs/prod-ca-2021.crt` và `gara-bot-server/certs/prod-ca-2021.crt`. |
| `DB_MAX_CONNECTIONS` | `10` | Khớp mặc định an toàn cho Supavisor Session Pooler. |
| `DB_SSL_REJECT_UNAUTHORIZED` | *(Không set hoặc `true`)* | Mặc định xác thực chứng chỉ TLS nghiêm ngặt (`rejectUnauthorized: true`). |
| `JWT_SECRET`, `R2_*`, `TELEGRAM_*`, `FRONTEND_URL` | **Giữ nguyên** | Không thay đổi API contract, JWT, bcrypt hay R2. |

*Lưu ý Vercel:* Không cần thay đổi biến môi trường trên Vercel nếu URL backend Render (`VITE_API_URL`) giữ nguyên.

---

## 2. Quyền Database Role cho Backend

- **Hiện tại trên Supavisor Session Pooler:** Role `postgres` (`rolsuper = false`, `rolbypassrls = true`), có toàn quyền `SELECT/INSERT/UPDATE/DELETE` trên 21 bảng, `SELECT` trên 2 view, và `USAGE` trên `vehicles_import_id_seq`.
- **Tùy chọn tối giản quyền (Least-Privilege Role):** Có thể tạo role riêng `vtauto_backend` (`NOINHERIT NOCREATEDB NOCREATEROLE NOSUPERUSER`) theo mẫu ở cuối `scripts/migration/02_supabase_security.sql` kèm policy `FOR ALL TO vtauto_backend USING (true) WITH CHECK (true)`. Dù dùng `postgres` hay `vtauto_backend`, `anon` và `authenticated` vẫn bị chặn hoàn toàn (RLS bật + zero privileges + Data API OFF).

---

## 3. Quy trình Đồng bộ Dữ liệu Lần cuối & Cutover

1. **Áp dụng SQL Patch trước cutover (do DB operator/ChatGPT chạy trên `yagemqvxkgowmjemzxzo`):**
   - Thực thi `scripts/migration/05_patch_public_vehicle_images_view.sql` để `public_vehicle_images` loại trừ cả `sold` và `deposited`.
2. **Tạm dừng ghi dữ liệu (Maintenance Window 10–15 phút):**
   - Bật chế độ bảo trì / tạm ngừng thao tác ghi từ frontend & Telegram bot lên Neon.
3. **Kiểm tra & đồng bộ delta cuối từ Neon:**
   - Chạy `00_preflight.mjs` (mục 6) để phát hiện mọi dòng mới/sửa trên Neon sau mốc `2026-12-06T04:38:45.892Z`.
   - Nếu có delta: chạy `backup-neon.mjs` tạo snapshot cuối và đồng bộ các bản ghi thay đổi sang `yagemqvxkgowmjemzxzo` (vẫn loại trừ `vehicle_images` legacy và `_neon_migrations`).
4. **Xác minh toàn diện (`04_verify_migration.mjs`):**
   - Chạy `node scripts/migration/04_verify_migration.mjs` (đã bao gồm kiểm tra định nghĩa `public_vehicles` & `public_vehicle_images` có `security_invoker=true`, loại trừ `sold` và `deposited`).
5. **Chuyển đổi Render:**
   - Cập nhật `DATABASE_URL` + `DB_SSL_CA=certs/prod-ca-2021.crt` + `DB_MAX_CONNECTIONS=10` trên Render và deploy nhánh đã merge/phê duyệt.
   - Kiểm tra `GET /health/db` trả `200` (`PostgreSQL 17.12`), test đăng nhập Admin/Staff, đọc xe, CheckSheet, Public Web, và gỡ bảo trì.

---

## 4. Phương án Rollback An toàn (Xử lý cả INSERT, UPDATE không có `updated_at`, và DELETE)

Không chỉ dựa vào `created_at`/`updated_at` (vì nhiều bảng như `tasks`, `move_logs`, `vehicle_option_defs`, `task_activity_logs` không có `updated_at`, và timestamp không phát hiện được bản ghi bị `DELETE`).

Sử dụng script [06_rollback_delta_sync.mjs](../scripts/migration/06_rollback_delta_sync.mjs) để so sánh **toàn bộ khóa chính (PK) và SHA-256 nội dung từng dòng** trên cả 21 bảng:

- **Trường hợp 1 — Lỗi ngay lúc cutover, chưa có ghi mới trên Supabase:**
  1. Đổi `DATABASE_URL` trên Render về lại Neon (có thể giữ hoặc bỏ `DB_SSL_CA` vì Neon dùng CA chuẩn).
  2. Redeploy Render — dữ liệu Neon nguyên vẹn 100%.
- **Trường hợp 2 — Đã phát sinh INSERT / UPDATE / DELETE trên Supabase trước khi rollback:**
  1. Bật maintenance / khóa ghi trên backend ngay lập tức.
  2. Chạy đối chiếu diff (chỉ đọc):
     ```bash
     node scripts/migration/06_rollback_delta_sync.mjs --dry-run
     ```
  3. Thực thi đồng bộ ngược từ Supabase về Neon (áp dụng INSERT/UPDATE theo thứ tự cha → con, và DELETE theo thứ tự con → cha nếu truyền `--allow-deletes`):
     ```bash
     node scripts/migration/06_rollback_delta_sync.mjs --execute --allow-deletes
     ```
  4. Chuyển `DATABASE_URL` trên Render về lại Neon và xác nhận `/health/db`.

---

## 5. Kiểm tra Auto-Deploy Render & Smoke Test Production

1. **Trước khi merge `migration/supabase-postgresql` vào `main`:**
   - Kiểm tra [render.yaml](../render.yaml): `rootDir: gara-bot-server`, `buildCommand: npm install && npm run build`, `startCommand: npm start`, `healthCheckPath: /health`.
   - Kiểm tra Render Dashboard → **Settings → Build & Deploy → Auto-Deploy**:
     - Nếu `Auto-Deploy = Yes`, ngay khi push `main`, Render sẽ tự động build & deploy nhánh `main` (lúc này nếu `DATABASE_URL` trên Render vẫn là Neon, backend vẫn chạy được bình thường với `rejectUnauthorized: true` vì Neon dùng public CA).
     - Khuyến nghị: Tạm chuyển `Auto-Deploy` hoặc cập nhật biến môi trường Render đồng bộ cùng lúc deploy cutover.
2. **Smoke test Production sau cutover:**
   - Chạy [07_smoke_test_prod.mjs](../scripts/migration/07_smoke_test_prod.mjs) (chỉ đọc GET): kiểm tra `/health`, `/health/db` (PostgreSQL 17.12), `/api/public/vehicles` (0 lộ `sold`/`deposited`/`cost_price`), đăng nhập Admin & Staff, `/api/vehicles`, `/api/checksheets`, `/api/tasks`, và kiểm tra mở giao diện Admin/Staff/Public Web/R2 trên trình duyệt.
