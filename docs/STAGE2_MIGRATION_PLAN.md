# VT AUTO — Stage 2: Migration Preparation & Runbook

**Branch:** `migration/supabase-postgresql`  
**Source Database:** Neon PostgreSQL 18.7 (`neondb`)  
**Target Database:** Supabase PostgreSQL 17 (`yagemqvxkgowmjemzxzo`)  
**Backend:** Node.js / Express (`gara-bot-server`, Express JWT + bcryptjs + `pg`)  
**Storage:** Cloudflare R2 (unchanged)  
**Frontend:** React / Vite on Vercel (unchanged)

---

## 1. Backup Location & Integrity

- **Backup Directory (gitignored via `.gitignore` -> `backups/`):** `backups/neon-backup-20261206/`
- **Files:**
  - `schema.sql` — Live Neon DDL (`pg_catalog` export, PG 17 compatible)
  - `data.sql` — Topologically ordered `INSERT` statements + `setval` sequences
  - `full_backup.sql` — Combined `schema.sql` + `data.sql`
  - `data.json` — Lossless JSON snapshot (22 tables + sequence state)
  - `manifest.json` — Row counts, PG version, SHA-256 checksums
- **Checksum Verification:** All 4 artifacts (`schema.sql`, `data.sql`, `full_backup.sql`, `data.json`) verified against `manifest.json` SHA-256 hashes (`CHECKSUM_OK`).
- **Privacy & Security:** Backup files contain `users.password_hash` and employee PII; `backups/` is excluded in `.gitignore` and MUST NEVER be committed to GitHub.

### Restore-ability Check
- `schema.sql` and `data.sql` are wrapped in `BEGIN; ... COMMIT;`, use `DO $$ BEGIN CREATE TYPE ... EXCEPTION WHEN duplicate_object THEN NULL; END $$;`, `CREATE TABLE IF NOT EXISTS`, topological insert order across all 21 foreign keys, and explicit `setval()` sequence restoration.
- Target restore test should be run against an **isolated test PostgreSQL 17 database** (never production Neon and never production R2).

---

## 2. PostgreSQL 18 → PostgreSQL 17 Compatibility

| Feature / Catalog Item | Neon (PG 18.7) | Supabase (PG 17) | Status |
|---|---|---|---|
| `NOT NULL` constraints (`pg_constraint.contype = 'n'`) | PG 18 stores `contype='n'` rows | PG 17 does not support PG 18 `contype='n'` syntax | **Handled:** `01_supabase_schema.sql` uses inline `NOT NULL` and excludes `contype='n'` |
| `gen_random_uuid()` | Built-in | Built-in | **Compatible** |
| 7 custom `ENUM` types | `public.*` | `public.*` | **Compatible** |
| `JSONB` (`check_sheets`, `vehicles.options`, `tasks.checklist`, logs) | Standard `jsonb` | Standard `jsonb` | **Compatible** |
| `DATE` / `TIME` / `TIMESTAMPTZ` | Standard | Standard + `pg.types.setTypeParser(1082, val => val)` preserved | **Compatible** |
| `vehicles_import_id_seq` | `bigint` sequence | `bigint` sequence | **Compatible** |
| `public_vehicles`, `public_vehicle_images` views | Standard SQL views | Standard SQL views + `security_invoker = true` | **Compatible** |
| `auth` / `storage` / system schemas | Not exported | Untouched (`public` schema only) | **Compatible** |

---

## 3. Migration Scripts (`scripts/migration/`)

1. **`scripts/migration/backup-neon.mjs`** — Read-only `REPEATABLE READ` snapshot exporter from Neon.
2. **`scripts/migration/01_supabase_schema.sql`** — Target PG 17 schema (7 enums, 1 sequence, 21 operational tables, 21 FKs, all indexes including `vehicles_plate_idx` allowing duplicate plates, 2 public views, no `vehicles_import` triggers, no `auth`/`storage` schema edits).
3. **`scripts/migration/02_supabase_security.sql`** — Enables RLS on all 21 tables with zero permissive policies for `anon`/`authenticated`, drops legacy policies, sets `security_invoker = true` on `public_vehicles` and `public_vehicle_images`, revokes all `anon`/`authenticated` Data API privileges, and documents a least-privilege `vtauto_backend` role template.
4. **`scripts/migration/03_supabase_data_migration.mjs`** — Default `--dry-run`. In `--execute` mode, requires `TARGET_DATABASE_URL` (never reads `DATABASE_URL`), preserves all business rows, **excludes the 749 legacy `vehicle_images` rows** (keeping the empty table), **preserves 3 `vehicle_documents` rows**, **preserves `check_sheets.exterior_photos`**, **preserves duplicate-plate vehicles**, skips `_neon_migrations`, and restores sequences.
5. **`scripts/migration/04_verify_migration.mjs`** — Read-only post-migration reconciliation against `TARGET_DATABASE_URL` and `data.json` (row counts, UUID sets, `exterior_photos`, `vehicle_documents`, `vehicle_images = 0`, no `vehicles_import` triggers, RLS enabled, `public_vehicles` leak check).

---

## 4. Security & Backend Compatibility (`gara-bot-server`)

- **Express JWT + bcryptjs:** Preserved; no migration to Supabase Auth.
- **Data API Hardening:** `02_supabase_security.sql` revokes `anon`/`authenticated` access and enables RLS. In Supabase Dashboard, **disable Data API** (`Project Settings -> Data API -> Enable Data API = OFF`) as defense-in-depth.
- **TLS Certificate Verification:** Updated `gara-bot-server/src/database/index.ts` and `config/index.ts` so `rejectUnauthorized` defaults to `true` (instead of hardcoded `false`), with optional `DB_SSL_CA` / `PGSSLROOTCERT` support.
- **Supavisor Session Pooler:** Default `DB_MAX_CONNECTIONS` tuned to `10` (configurable via env) with `keepAlive: true` and `connectionTimeoutMillis: 15000` for Supavisor Session Pooler (`:5432` session mode).
- **DATE Parser:** `pg.types.setTypeParser(1082, (val: string) => val)` preserved unchanged.
- **Deferred Task:** `vehicles_import` legacy table/logic is intentionally left untouched in Stage 2 and recorded as a separate future cleanup task.

---

## 5. Independent Test, Cutover & Rollback Plan

### 5.1. Independent Test Environment
- Provision a separate test PostgreSQL 17 database (or Supabase staging project) — **never** run test writes/deletes against production Neon, target Supabase `yagemqvxkgowmjemzxzo` (until approved), or production R2 objects.
- Test checklist before production cutover:
  - [ ] Admin & Staff login (`POST /api/auth/login` with existing bcrypt `password_hash`)
  - [ ] Vehicle CRUD, duplicate plate creation/editing, Staff delete blocked
  - [ ] CheckSheet In/Out load & save (`exterior_photos`, `interior`, `exterior`, `out_check`)
  - [ ] Tasks Kanban (including `sold` column & snapshots)
  - [ ] Public Web (`GET /api/public/vehicles`) — confirm **zero** `sold`, `deposited`, or `is_public = false` vehicles and **zero** internal fields (`cost_price`, `plate`, `note`) are exposed
  - [ ] R2 image upload/download presigned URLs using test prefix/bucket only (do NOT delete the 22 orphan R2 objects)

### 5.2. Cutover Write-Freeze Plan
1. Announce maintenance window (15–30 minutes) and put frontend/backend into read-only or maintenance mode (stop writes to Neon).
2. Run final `backup-neon.mjs` delta/fresh snapshot.
3. Execute `01_supabase_schema.sql` -> `03_supabase_data_migration.mjs --execute` -> `02_supabase_security.sql` on `yagemqvxkgowmjemzxzo`.
4. Run `04_verify_migration.mjs` and confirm 100% pass.
5. Update `DATABASE_URL` on backend host (Render) to Supabase Supavisor Session Pooler URL, verify `/health`, and lift maintenance mode.

### 5.3. Rollback & Data Preservation Plan
- **Before any writes on Supabase:** Rollback is instant — revert `DATABASE_URL` on Render back to Neon (`neondb` was never modified).
- **If writes already occurred on Supabase after cutover:**
  1. Freeze writes on Supabase immediately.
  2. Export delta rows (`created_at >= cutover_ts` or `updated_at >= cutover_ts`) from Supabase using a read-only script before switching `DATABASE_URL` back to Neon.
  3. Replay delta rows into Neon, verify row counts, and resume on Neon.
