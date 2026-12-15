# White-label rollout and verification

**Status: ready for controlled production deployment once database migration `045_white_label_sites.sql` is reviewed and applied with explicit approval.** A partner domain is not required for an administrator to manage or preview T-auto.

## Architecture & Compatibility

- **Single repository & two existing Vercel projects:** Admin (`admin-vtauto.vercel.app`) and Customer (`vtautocustomer.vercel.app`, built with `VITE_APP_MODE=public`) remain unchanged in project topology.
- **Shared inventory & storage:** All partner sites read from the existing `vehicles` table and existing R2 `vehicle-images` bucket without duplicating records or vehicle images.
- **Branding assets:** Admin uploads (`POST /api/branding-assets`) store PNG/JPEG/WebP files (max 2 MB, magic-byte validated) under `branding/<uuid>.<ext>` in the existing R2 `vehicle-images` bucket and serve them via `GET /api/branding-assets/:key` with `nosniff` and `default-src 'none'; sandbox`.
- **Legacy VT AUTO preservation:** `https://vtautocustomer.vercel.app` (or `VITE_LEGACY_PUBLIC_ORIGIN`) continues using `/api/public/settings`, legacy logo, static `/favicon.ico`, and `/api/public/vehicle-requests`.

## Preview & Customer-Request Security

- Sign in as an administrator, open **Website đối tác** (`/website-doi-tac`), select **T-auto** (or create a new draft), edit branding/contacts, click **Lưu thay đổi**, and click **Xem trước website**.
- Preview opens the customer application in a new tab (`/?mode=public#preview=<token>`) using a short-lived (15 min) HMAC-SHA256 preview-scoped token (`scope: 'white-label-preview'`, derived from `config.jwt.secret`), stored in `sessionStorage` after stripping the URL fragment, with `<meta name="robots" content="noindex, nofollow, noarchive">`.
- `carRequestEnabled` is disabled in preview and on non-legacy sites.
- On the backend, `POST /api/public/vehicle-requests` enforces both `rejectPreviewCredentials` (blocks preview-scoped Bearer tokens) and `requireLegacyVehicleRequestOrigin` (blocks requests carrying a non-VT AUTO browser `Origin`).

## Database Migration (`migrations/045_white_label_sites.sql`)

- Additive-only (`CREATE TABLE IF NOT EXISTS public.white_label_sites`, `ON CONFLICT (brand_key) DO NOTHING` seed for `t_auto` as `status = 'draft'`, `enabled = false`, `origin = NULL`).
- Includes `updated_at` trigger (`trg_white_label_sites_updated_at`), RLS enabled, and explicit `REVOKE ALL` from `PUBLIC`, `anon`, and `authenticated` with `GRANT ALL` to `service_role`.
- Rollback script: `migrations/045_white_label_sites.rollback.sql`.

## Deployment Checklist (Requires Explicit Approval)

1. **Verify live database state (read-only):** Confirm `public.white_label_sites` does not yet exist on the production Supabase PostgreSQL instance (`DATABASE_URL`) and confirm `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET_IMAGES` are configured on Render.
2. **Apply additive migration:** Execute `migrations/045_white_label_sites.sql` against the production database. Verify `t_auto` exists with `status = 'draft'`, `enabled = false`, `origin IS NULL`.
3. **Merge & deploy backend (Render):** Merge `feature/multi-tenant-white-label` to `main` (or deploy branch) so `gara-bot-server` exposes `/api/branding/sites`, `/api/branding-assets`, `/api/preview/*`, `/api/public/branding`, and `requireLegacyVehicleRequestOrigin`.
4. **Deploy frontends (2 existing Vercel projects):**
   - Admin Vercel project (`admin-vtauto.vercel.app`) with `VITE_API_URL` pointing to Render.
   - Customer Vercel project (`vtautocustomer.vercel.app`) with `VITE_APP_MODE=public` and `VITE_API_URL` pointing to Render.
5. **Post-deploy smoke checks (non-destructive):**
   - Confirm VT AUTO Customer (`https://vtautocustomer.vercel.app`) loads legacy branding, vehicles, images, and vehicle-request form.
   - Sign into VT AUTO Admin, open **Website đối tác**, verify **T-auto** loads, upload a logo to R2, save, and open **Xem trước website** to confirm T-auto renders with shared vehicles/images and `noindex`.

## Rollback Plan

1. **Application rollback:** Redeploy the previous production commit on Render and both Vercel projects. Existing VT AUTO tables and routes are untouched.
2. **Database rollback (only if needed after app rollback):** Run `migrations/045_white_label_sites.rollback.sql` to drop `trg_white_label_sites_updated_at`, `set_white_label_sites_updated_at()`, and `public.white_label_sites`. Uploaded `branding/*` objects in R2 can be left in place or deleted separately without affecting `vehicles/*`.
