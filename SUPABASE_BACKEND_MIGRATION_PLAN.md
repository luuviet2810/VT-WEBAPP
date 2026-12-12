# VT AUTO — KẾ HOẠCH CHUYỂN ĐỔI BACKEND TỪ RENDER SANG SUPABASE EDGE FUNCTIONS

**Ngày kiểm toán & lập kế hoạch:** 12/12/2026  
**Supabase Project:** `yagemqvxkgowmjemzxzo` (PostgreSQL 17.12, Data API = OFF)  
**Lưu trữ Media:** Cloudflare R2 (`vehicle-images`, `vehicle-documents`, `checksheet-photos`)  
**Frontend Hosting:** Vercel (`admin-vtauto.vercel.app`, `vtautocustomer.vercel.app`)  
**Phạm vi:** Audit backend Express (`gara-bot-server/`), thiết kế kiến trúc mục tiêu, PoC cô lập (`supabase/functions/vtauto-api-poc/index.ts`), benchmark thực tế, và lộ trình chuyển đổi an toàn.

---

## 1. Bảo toàn hiện trạng Git & Hệ thống trước kiểm toán

- **Branch đang kiểm tra:** `main` (HEAD `4558ea0`), vẫn giữ nhánh dự phòng `migration/supabase-postgresql`, `stable-build`, `backup/pre-continue-restore`, `backup-before-restore-20261117` và `stash@{0}: On main: backup before recovery`.
- **Thay đổi chưa commit được bảo toàn nguyên vẹn:**
  - [VehicleList.tsx](src/pages/VehicleList.tsx): Chứa bản nâng cấp sửa lỗi thumbnail (coalesced batch refresh + per-URL retry reset), không bị ghi đè.
  - Notification Hub N2.2 / N3 / N4 đã có trong `gara-bot-server/src/notifications/` (`notificationWorker.ts`, `notificationDispatcher.ts`, `eventRegistry.ts`, `topicRouter.ts`, `messageRenderer.ts`, `telegramTransport.ts`, `taskOverdue.service.ts`, `checksheetInspector.ts`, `notificationSettings.service.ts`).
- **Nguyên tắc giữ nguyên:** Không xóa/sửa dữ liệu Supabase `yagemqvxkgowmjemzxzo`, không thay đổi R2 object, không đổi `VITE_API_URL` production, không tắt Render, không đổi sang Supabase Auth.

---

## 2. Kiến trúc hiện tại vs Kiến trúc mới

### 2.1. Kiến trúc hiện tại
```text
[Vercel Frontend: Admin + Public Web]
        │ (HTTPS REST + Bearer JWT)
        ▼
[Render Free Web Service: gara-bot-server (Express + Node.js)]
   ├─ Auth (JWT + bcryptjs) & RBAC
   ├─ 16 Route Modules + 17 Controllers
   ├─ NotificationWorkerLifecycle (setInterval 5s) + Telegram Polling
   └─ R2 S3 Presigner (@aws-sdk/client-s3)
        │ (pg.Pool over Supavisor Session Pooler :5432 + CA TLS)
        ▼
[Supabase PostgreSQL 17.12 (yagemqvxkgowmjemzxzo)] + [Cloudflare R2]
```

### 2.2. Kiến trúc mới đề xuất (Supabase Edge Functions + pg_cron)
```text
[Vercel Frontend: Admin + Public Web]
        │ (HTTPS REST + Bearer JWT hiện tại, --no-verify-jwt trên Edge Gateway)
        ▼
[Supabase Edge Functions (Deno 2 / Node-compat Express)]
   ├─ vtauto-api        : Router Express hiện tại (16 route modules, giữ nguyên API contract)
   ├─ vtauto-tg-webhook : Webhook Telegram thay cho polling vô hạn
   └─ vtauto-notify-cron: Chạy processOutboxOnce() + taskOverdue theo lịch Supabase Cron
        │ (pg.Pool max=2..3 qua Supavisor Transaction/Session Pooler)
        ▼
[Supabase PostgreSQL 17.12 (yagemqvxkgowmjemzxzo)] + [Cloudflare R2]
```

---

## 3. Kiểm kê & Bảng tương thích từng module `gara-bot-server` với Supabase Edge Runtime

Supabase Edge Functions chạy trên **Deno 2 Edge Runtime** với hỗ trợ `npm:` specifiers và tương thích Node.js built-ins (`crypto`, `path`, `url`, `fs` read-only cho file đóng gói cùng function), nhưng **không phải tiến trình chạy liên tục (long-running daemon)**: mỗi isolate có giới hạn bộ nhớ (~150–256 MB), CPU time per request, wall-clock timeout (~150s–400s tùy gói) và tự đóng khi nhàn rỗi.

### 3.1. Nhóm có thể tái sử dụng gần như nguyên trạng (Sửa tối thiểu import & env)

| Module / File | Thành phần chính | Tương thích Edge | Điều chỉnh cần thiết |
|---|---|---|---|
| `src/routes/*.ts` (16 files) | Express `Router()` | **Cao** | Giữ nguyên 100% đường dẫn & middleware chain; gắn prefix `/<function-name>` hoặc xử lý base path. |
| `src/middleware/auth.middleware.ts`, `rbac.middleware.ts`, `validate.middleware.ts`, `error.middleware.ts` | `jsonwebtoken`, `zod`, RBAC Admin/Staff | **Cao** | Đọc `JWT_SECRET` qua `Deno.env.get` / `process.env`; deploy với `--no-verify-jwt` để Supabase Gateway không chặn custom Express JWT. |
| `src/controllers/vehicles.controller.ts` | CRUD xe, `resolveCoverImageUrls`, `enqueueNotificationSafely` | **Cao** | Giữ nguyên logic SQL & presign cover; chú ý `pg.Pool` pool size nhỏ. |
| `src/controllers/vehicleMedia.controller.ts` | Ảnh/giấy tờ xe + presign R2 | **Cao** | Giữ nguyên; kiểm tra tốc độ ký batch R2 để không chạm wall-clock timeout. |
| `src/controllers/checksheets.controller.ts`, `tasks.controller.ts`, `positions.controller.ts`, `attendance.controller.ts`, `move-logs.controller.ts`, `employees.controller.ts`, `vehicleOptions.controller.ts`, `websiteSettings.controller.ts`, `vehicleWorkflow.controller.ts`, `vehicleRequests.controller.ts`, `publicVehicleRequests.controller.ts` | Nghiệp vụ CRUD & Transaction | **Cao** | Giữ nguyên 100% logic SQL, transaction `BEGIN/COMMIT` và API contract. |
| `src/controllers/public.controller.ts` | Public Web (`public_vehicles`, `public_vehicle_images`) | **Cao** | Giữ nguyên; `public_images` nên cache header ngắn hoặc tối ưu batch signing. |
| `src/services/auth.service.ts`, `activity-log.service.ts`, `rate-limit.service.ts`, `vehicleRequest.service.ts` | `bcryptjs`, DB queries | **Cao** | `bcryptjs` (pure JS) tương thích Deno/Edge tốt hơn native `bcrypt` C++ addon. |
| `src/storage/r2.service.ts` | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | **Cao** | Tương thích qua `npm:@aws-sdk/client-s3`; **lưu ý**: bỏ/kiểm tra tham chiếu `path`/`fs` nếu không cần, cấu hình `region: 'auto'`. |
| `src/utils/date.ts`, `phoneKr.ts`, `carCatalog.ts` | Pure TypeScript utilities | **100%** | Giữ nguyên nguyên trạng; giữ `pg.types.setTypeParser(1082, val => val)`. |

### 3.2. Nhóm bắt buộc phải chỉnh sửa để chạy trên Serverless / Edge

| Module / File | Nguyên nhân không tương thích nguyên trạng | Phương án chỉnh sửa |
|---|---|---|
| `src/database/index.ts` | Dùng `fs.readFileSync(caPath)` tìm file CA trên đĩa & `maxConnections = 10` (quá lớn nếu nhiều Edge isolate mở đồng thời). | Chuyển sang **Transaction Pooler (`:6543`)** hoặc truyền nội dung CA qua secret env (`DB_SSL_CA_PEM`), giảm `max` xuống **`2–3` kết nối/isolate**, tắt `keepAlive` dài hạn hoặc dùng `@neondatabase/serverless` / `postgres` (Deno native) tương thích Supavisor. |
| `src/config/index.ts` | Dùng `dotenv.config()` + `fs`/`path` đọc `.env` nhiều tầng từ đĩa. | Trên Supabase Edge, toàn bộ biến môi trường được nạp sẵn qua `supabase secrets set` (`process.env` / `Deno.env`). |
| `src/index.ts` | Gọi `app.listen(port)` và khởi động `startBotPolling()` + `NotificationWorkerLifecycle.start()`. | Tách `app` Express khỏi `app.listen()` (hoặc `app.listen(8000)` theo chuẩn Deno Edge); gỡ polling vô hạn khỏi request handler. |
| `src/telegram/bot.ts` & `src/api/telegram.routes.ts` | Dùng Telegraf `startBotPolling()` (`launch()` vòng lặp long-polling). | Chuyển sang **Telegram Webhook** (`POST /api/telegram/webhook` có xác thực `X-Telegram-Bot-Api-Secret-Token`). |
| `src/notifications/notificationWorker.ts` | `NotificationWorkerLifecycle` dùng `setInterval(5000)` chạy vô hạn trong RAM. | **Tách bỏ `NotificationWorkerLifecycle` trên Edge**; giữ nguyên `processOutboxOnce()` (đã có sẵn lease + retry + idempotency!) và gọi qua **Supabase Cron (`pg_cron` + `pg_net`)** mỗi 1 phút hoặc trigger định kỳ. |
| `src/notifications/taskOverdue.service.ts` | Chạy kiểm tra quá hạn theo chu kỳ nền. | Gọi trong Edge Function Cron riêng (ví dụ mỗi 15–30 phút). |
| `src/supabase.ts` | File legacy từ trước khi chuyển Express + `pg`. | Có thể bỏ không bundle vào Edge Function (không dùng trong flow chính). |

---

## 4. Kiến trúc Notification Hub Serverless (N2.2 / N3 / N4)

- **Giữ nguyên Transactional Outbox:** Mọi nghiệp vụ (`vehicles`, `tasks`, `check_sheets`, `vehicle_requests`) vẫn ghi vào `notification_outbox` trong transaction hoặc `enqueueNotificationSafely()` như hiện tại — **không mất sự kiện khi Edge Function tắt**.
- **Không dùng `setInterval` vô hạn:** Gỡ bỏ vòng lặp nền; thay bằng Edge Function `vtauto-notify-cron` chỉ gọi `processOutboxOnce()` (hiện tại [notificationWorker.ts](gara-bot-server/src/notifications/notificationWorker.ts) đã có sẵn lease lock, exponential backoff retry, `notification_deliveries` idempotency và sanitize token).
- **Chống gửi trùng khi chạy song song Render và Supabase:**
  - Trong giai đoạn chạy song song, **chỉ bật Notification Worker ở MỘT nơi** (`NOTIFICATION_HUB_ENABLED=true` chỉ bật ở bên đang xử lý chính, bên còn lại đặt `false`) hoặc dựa vào cơ chế atomic lease `FOR UPDATE SKIP LOCKED` trên bảng `notification_outbox`.
- **Bảo toàn đầy đủ:** Giữ nguyên 5 Telegram Topics và 15 loại thông báo đã cấu hình; không bật các cảnh báo hệ thống đã tạm hoãn.

---

## 5. Kết quả Proof of Concept (PoC)

Đã tạo PoC Edge Function cô lập tại [supabase/functions/vtauto-api-poc/index.ts](supabase/functions/vtauto-api-poc/index.ts) (dùng `npm:express`, `npm:pg`, `npm:jsonwebtoken`, `npm:@aws-sdk/client-s3`, `npm:@aws-sdk/s3-request-presigner`, kèm `pg.types.setTypeParser(1082)` và RBAC).

**Lưu ý môi trường:** Máy hiện tại chưa cài `deno` và `supabase` CLI nên chưa deploy/đo cold start trực tiếp trên Edge cloud; phần thực thi PoC đã được kiểm chứng bằng tiến trình backend cục bộ kết nối trực tiếp Supabase PostgreSQL `yagemqvxkgowmjemzxzo` + Cloudflare R2 thật (read-only):

| Endpoint kiểm thử | Kết quả | Thời gian phản hồi |
|---|---|---|
| `GET /health` | **HTTP 200** | `28 ms` |
| `GET /health/db` (Supabase PG 17.12, TLS CA) | **HTTP 200** | `294 ms` |
| `GET /api/vehicles` (không JWT) | **HTTP 401** | `7 ms` |
| `GET /api/auth/me` (Admin JWT hiện tại) | **HTTP 200** | `46 ms` |
| `GET /api/vehicles` (Staff JWT, 126 xe) | **HTTP 200** | `369 ms` |
| `DELETE /api/vehicles/:id` (Staff JWT — kiểm tra RBAC) | **HTTP 403** | `49 ms` |
| `POST /api/storage/presigned-download` (R2 S3 Presign) | **HTTP 200** | `89 ms` |

---

## 6. Benchmark hiệu năng & Chi phí

### 6.1. Số liệu đo thực tế trên Render hiện tại (`https://vt-webapp.onrender.com`)

| Phép đo | Thời gian đo thực tế | Ghi chú |
|---|---|---|
| Render `/health` (lần 1 — khi đang thức) | `232 ms` | *Lưu ý: Render Free sẽ sleep sau 15 phút không có traffic; khi bị ngủ, cold start thực tế thường mất **30–60 giây**.* |
| Render `/health` (warm) | `109 ms` | — |
| Render `/health/db` (warm) | `172 ms` | Kết nối tới Supabase Tokyo (`ap-northeast-1`). |
| Render `/api/public/vehicles` (warm) | `195 ms` | — |
| Render `/api/public/images` (warm, 110 ảnh) | `2,124 ms` | Ký 110 cặp URL + query DB. |
| Supabase Edge Functions (Cold / Warm start) | **Chưa đo thực tế** | Chưa có `supabase` CLI/deploy PoC lên cloud để đo chính xác; theo đặc tả Supabase Edge Runtime, cold start Isolate thường vài trăm ms (nhanh hơn nhiều so với 30–60s sleep của Render Free), nhưng **phải đo thực tế sau khi deploy PoC** trước khi kết luận. |

### 6.2. Dự kiến chi phí & Hạn mức gói Free Supabase

| Tài nguyên | Hạn mức Free Supabase | Ước tính VT AUTO | Đánh giá |
|---|---|---|---|
| **Edge Function Invocations** | `500,000` lượt gọi / tháng | ~30,000–100,000 lượt / tháng (bao gồm cron 1 phút/lần = ~43,200 lượt) | **Đủ trong gói Free** (nếu cron 2–5 phút/lần chỉ tốn ~9,000–21,000 lượt). |
| **PostgreSQL Database Size** | `500 MB` | Hiện tại ~15–25 MB (933 bản ghi + metadata) | **Rất dư dả**. |
| **Cloudflare R2** | `10 GB` lưu trữ, `0$` egress | ~400 MB đang dùng | **0 USD/tháng**. |
| **Vercel Frontend** | `100 GB` bandwidth | < 5 GB/tháng | **0 USD/tháng**. |
| **Tổng chi phí dự kiến** | — | — | **0 USD/tháng** (nằm trong hạn mức Free nếu giữ cron hợp lý và giới hạn số lượng function). |

---

## 7. Rủi ro kỹ thuật & Phương án xử lý

1. **Giới hạn Connection Pool trong Serverless:** Mỗi Edge Function isolate có thể tạo pool riêng. Nếu traffic tăng đột biến, Supavisor Session Pooler (`:5432`) có thể hết slot → **Bắt buộc chuyển sang Transaction Pooler (`:6543`)** với `max: 2–3` trên mỗi isolate (và kiểm tra `pg` không dùng prepared statements không tương thích transaction mode — `node-pg` mặc định dùng unnamed statements nếu không truyền `name`, hoàn toàn tương thích!).
2. **Xác thực JWT tại Gateway Supabase:** Mặc định Supabase Edge Functions kiểm tra JWT của Supabase Auth ở gateway và sẽ trả `401 Invalid JWT` với Express JWT (`JWT_SECRET`). **Bắt buộc deploy với cờ `--no-verify-jwt`** (hoặc `verify_jwt = false` trong `supabase/config.toml`) để Express middleware tự xác thực JWT hiện tại.
3. **Cold Start khi bundle nặng:** Nếu đóng gói toàn bộ `telegraf`, `@aws-sdk/client-s3`, `pg` vào 1 file quá lớn, cold start sẽ chậm hơn → cần đo thời gian boot thực tế sau khi deploy PoC lên `yagemqvxkgowmjemzxzo`.
4. **Telegram Bot Polling:** Edge Function không giữ được tiến trình polling vô hạn → phải chuyển sang Webhook hoặc giữ tạm Telegram polling trên Render cho tới khi webhook hoạt động ổn định.
5. **`/api/public/images` mất 2.1s:** Cần kiểm tra tối ưu tốc độ truy vấn/ký ảnh (hoặc cache ngắn trên Edge/Vercel) để tránh chậm trang chủ Public Web.

---

## 8. Kế hoạch chuyển đổi & Rollback

### 8.1. Lộ trình chuyển đổi an toàn (Không gián đoạn)
1. **Bước 1 (Backup):** Chạy snapshot PostgreSQL đọc-only từ Supabase về local trước khi chạm cấu hình.
2. **Bước 2 (Triển khai PoC & Đo thật):** Cài Supabase CLI, deploy `vtauto-api-poc` lên `yagemqvxkgowmjemzxzo` (với `--no-verify-jwt` và `secrets`), đo thực tế cold start & warm start của Edge Function.
3. **Bước 3 (Port Backend hoàn chỉnh):**
   - Bọc toàn bộ `routes` Express hiện tại vào Edge Function `vtauto-api` (bỏ `fs.readFileSync`, nạp CA qua env PEM, pool `:6543` `max=2`).
   - Tách `vtauto-notify-cron` gọi `processOutboxOnce()` qua `pg_cron` (1–2 phút/lần) và chuyển Telegram sang Webhook `vtauto-tg-webhook`.
4. **Bước 4 (Chạy song song & Kiểm thử Preview):** Giữ Render chạy production; trỏ **Vercel Preview** sang URL Edge Function để kiểm thử toàn bộ Admin, Staff, CheckSheet, Tasks, Dashboard, Upload/Download R2, Public Web, Customer Car Request và Telegram Notifications.
5. **Bước 5 (Cutover & Ngắt Render):** Chỉ đổi `VITE_API_URL` production trên Vercel sang Supabase Edge Function sau khi Vercel Preview đạt 100% nghiệm thu; **giữ nguyên Render ở trạng thái standby 7–14 ngày** trước khi tắt hẳn.

### 8.2. Kế hoạch Rollback
- Vì Database (Supabase PG `yagemqvxkgowmjemzxzo`), Storage (Cloudflare R2) và JWT Secret **dùng chung giữa Render và Supabase Edge Functions**, việc rollback cực kỳ đơn giản:
  - Chỉ cần đổi `VITE_API_URL` trên Vercel về lại `https://vt-webapp.onrender.com` (và bật lại `NOTIFICATION_HUB_ENABLED=true` trên Render nếu đã tắt). **Không cần migrate ngược dữ liệu.**

---

## 9. Kết luận: **GO CÓ ĐIỀU KIỆN (Conditional GO)**

- **Về mặt kỹ thuật & dữ liệu:** **GO** — Hầu hết Express controllers, JWT/bcrypt, RBAC, PostgreSQL SQL, `pg.types.setTypeParser(1082)`, R2 presigner và Outbox của Notification Hub đều tái sử dụng được mà **không cần đổi database, không đổi R2, không buộc nhân viên đổi mật khẩu**.
- **Điều kiện bắt buộc trước khi thực thi chuyển đổi chính thức (chưa được bỏ qua):**
  1. Cài `supabase` CLI và **deploy PoC `vtauto-api-poc` lên Supabase để đo trực tiếp cold start / warm start / latency** (xác nhận thực sự nhanh hơn Render trong điều kiện thực tế).
  2. Chuyển đổi kết nối DB trên Edge sang **Transaction Pooler (`:6543`)** với `max: 2–3` và truyền CA certificate qua secret env (không phụ thuộc file hệ thống).
  3. Chuyển **Notification Hub Worker** và **Telegram Bot** sang `pg_cron` + Webhook trước khi tắt Render.
