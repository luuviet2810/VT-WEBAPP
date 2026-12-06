-- ============================================================
-- VT AUTO — Stage 2 Security Hardening for Supabase PostgreSQL
-- Target Project: yagemqvxkgowmjemzxzo
--
-- Security posture:
--   - Backend (gara-bot-server) connects directly via PostgreSQL (pg.Pool)
--     using Express JWT + bcryptjs (NOT Supabase Auth).
--   - Frontend (Admin & Public Web) NEVER calls Supabase PostgREST Data API.
--   - Therefore:
--       1. Enable RLS on ALL 21 tables in public schema with ZERO permissive
--          policies for anon/authenticated (blocks PostgREST table reads/writes,
--          especially users.password_hash).
--       2. Revoke ALL Data API privileges from anon and authenticated on all
--          public tables, views (public_vehicles, public_vehicle_images),
--          sequences, and functions.
--       3. Configure security_invoker on views (PG15+) so even if referenced,
--          views never bypass caller permissions.
--       4. Optionally disable Data API entirely in Supabase Dashboard:
--          Project Settings -> Data API -> Enable Data API = OFF
--          (or remove "public" from Exposed schemas).
-- ============================================================

BEGIN;

-- ============================================================
-- 1. ENABLE RLS ON ALL 21 PUBLIC TABLES (default-deny for PostgREST)
-- ============================================================

ALTER TABLE public."positions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."passkeys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."locations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."website_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."vehicle_option_defs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."auth_login_attempts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."activity_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."attendance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."vehicles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."vehicles_import" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."vehicle_images" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."vehicle_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."vehicle_workflow_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."move_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."check_sheets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."checksheet_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tasks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."task_activity_logs" ENABLE ROW LEVEL SECURITY;

-- Drop any legacy permissive policies if present
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- ============================================================
-- 2. SECURE VIEWS (security_invoker = true in PG 15+/PG 17)
-- ============================================================

ALTER VIEW public."public_vehicles" SET (security_invoker = true);
ALTER VIEW public."public_vehicle_images" SET (security_invoker = true);

-- ============================================================
-- 3. REVOKE ALL DATA API PRIVILEGES FROM anon & authenticated
-- ============================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON public."public_vehicles", public."public_vehicle_images" FROM anon, authenticated;
REVOKE USAGE ON SCHEMA public FROM anon, authenticated;

-- Ensure future objects in public are NOT granted to anon/authenticated
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;

COMMIT;

-- ============================================================
-- 4. OPTIONAL: LEAST-PRIVILEGE DEDICATED BACKEND ROLE TEMPLATE
-- ============================================================
-- Do NOT commit real passwords here. Execute interactively or via secure secret injection:
--
--   CREATE ROLE vtauto_backend WITH LOGIN PASSWORD '<STRONG_SECRET>' NOINHERIT NOCREATEDB NOCREATEROLE NOSUPERUSER;
--   GRANT USAGE ON SCHEMA public TO vtauto_backend;
--   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO vtauto_backend;
--   GRANT SELECT ON public.public_vehicles, public.public_vehicle_images TO vtauto_backend;
--   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vtauto_backend;
--   ALTER ROLE vtauto_backend SET search_path = public;
--
-- Note: Since RLS is enabled on all 21 tables with zero policies, a non-BYPASSRLS
-- custom role needs explicit backend policy OR BYPASSRLS (on Supabase, superuser
-- `postgres` or a role with explicit policies for `vtauto_backend` is required, because
-- Supabase dashboard disables granting SUPERUSER; `CREATE POLICY backend_all ON ... FOR ALL TO vtauto_backend USING (true) WITH CHECK (true)`
-- allows `vtauto_backend` full access while `anon`/`authenticated` remain 100% blocked!).
