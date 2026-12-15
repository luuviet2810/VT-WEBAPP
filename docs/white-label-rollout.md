# White-label rollout and verification

**Status: ready for controlled production deployment once pre-deployment gates are verified and explicit approval is given.** A partner domain is not required for an administrator to manage or preview T-auto.

## Active Runtime Architecture (Supabase + Vercel + R2)

- **Single shared Customer application & 2 existing Vercel projects:** Admin (`admin-vtauto.vercel.app`) and Customer (`vtautocustomer.vercel.app`, built with `VITE_APP_MODE=public`) deploy from the same repository. Routes, layouts, components, styles, cards, filters, vehicle details, galleries, responsive behavior, and business logic remain common.
- **Active Backend (Supabase Edge Function `vtauto-api`):** `gara-bot-server/src/edge.ts` is bundled by `node scripts/build-edge-function.mjs` into `supabase/functions/vtauto-api/index.ts` (Deno 2). Production does **not** use Render or Neon.
- **Authentication:** Custom JWT (`vtauto_auth_token`) via `/api/auth/login` and `/api/auth/me` on `VITE_API_URL` (the Supabase Edge Function URL). Supabase Auth is not used.
- **Shared Inventory & R2 Storage:** All brands read from the shared `public_vehicles` / `public_vehicle_images` views and existing Cloudflare R2 `vehicle-images` bucket (`vehicles/*`). Branding uploads (`POST /api/branding-assets`) store PNG/JPEG/WebP files (max 2 MB, magic-byte validated) under `branding/<uuid>.<ext>` in `vehicle-images` and serve them via `GET /api/branding-assets/:key` with `nosniff` and `default-src 'none'; sandbox`.
- **T-auto Private Draft:** `t_auto` remains `status = 'draft'`, `enabled = false`, `origin IS NULL`.

## Customer Requests & Preview Security

- The Customer UI disables customer requests (`carRequestEnabled = false`) for partner sites and previews.
- Preview opens `/?mode=public#preview=<token>` using a short-lived (15 min) HMAC-SHA256 preview-scoped token (`scope: 'white-label-preview'`, derived from `config.jwt.secret`), stored in `sessionStorage` after stripping the URL fragment, with `<meta name="robots" content="noindex, nofollow, noarchive">`.
- `POST /api/public/vehicle-requests` enforces `rejectPreviewCredentials` and `requireLegacyVehicleRequestOrigin`. **Origin is not authentication:** a caller can omit or forge it, so origin filtering alone does not establish complete tenant isolation. Do not enable partner requests until an enforceable attribution and authorization design is implemented.

## Pre-deployment Gates (Read-Only Dashboard & DB Verification)

1. **Supabase PostgreSQL (effective `VT_DB_URL` / `DATABASE_URL` target):**
   - Confirm recent recoverable backups exist.
   - Verify whether `public.white_label_sites` already exists, and verify the backend DB role (`postgres` with `BYPASSRLS` vs custom role) has access under `migrations/045_white_label_sites.sql` grants (`service_role`).
2. **Supabase Edge Functions (`vtauto-api`):**
   - Confirm `supabase/functions/vtauto-api/index.ts` has been rebuilt (`node scripts/build-edge-function.mjs`) so `/api/branding`, `/api/branding-assets`, `/api/preview`, and `/api/public/branding` are included.
   - Verify Edge Function secrets (without exposing values): `VT_DB_URL` / `DATABASE_URL`, `VT_JWT_SECRET` / `JWT_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_IMAGES`, `FRONTEND_URL`.
3. **Vercel (2 existing projects: Admin & Customer):**
   - Verify `VITE_API_URL` in both projects points to the active Supabase Edge Function (`https://<project-ref>.supabase.co/functions/v1/vtauto-api`).
   - Verify Customer uses `VITE_APP_MODE=public` (`npm run build:public`) and Admin does not. Confirm no T-auto domain is attached.
4. **Cloudflare R2 (`vehicle-images`):**
   - Confirm CORS and API token permissions allow the backend Edge Function to `PutObject`/`GetObject` under `branding/*` and allow Admin/Customer origins to load images.

## Coordinated Deployment Sequence (Requires Explicit Approval)

1. **Database:** Apply `migrations/045_white_label_sites.sql` to the production Supabase PostgreSQL database and verify `t_auto` is seeded with `status = 'draft'`, `enabled = false`, `origin IS NULL`.
2. **Backend (Supabase Edge Function):** Deploy the rebuilt `vtauto-api` Edge Function (`supabase functions deploy vtauto-api --no-verify-jwt`).
3. **Frontends (Vercel):** Merge `feature/multi-tenant-white-label` to `main` (or trigger deployments for the 2 existing Vercel projects: Admin and Customer).
4. **Post-deploy Smoke Checks:**
   - Verify VT AUTO Admin login + session restoration (`Auth` stability) and VT AUTO Customer (`https://vtautocustomer.vercel.app`) vehicle listing, images, and request form.
   - Open Admin → **Website đối tác** → **T-auto** → upload a logo (verifying real R2 `POST /api/branding-assets` + `GET /api/branding-assets/:key`) → **Lưu thay đổi** → **Xem trước website**.

## Routine Rollback

Roll back the Vercel frontend deployments and redeploy the prior `vtauto-api` Edge Function version. **Keep `public.white_label_sites`, its trigger, saved branding, and R2 objects intact.** `migrations/045_white_label_sites.rollback.sql` is intentionally a no-op.
