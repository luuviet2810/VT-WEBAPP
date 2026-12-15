-- ============================================================================
-- VT AUTO — Migration 046: Partner Self-Service Management
-- Purpose:
--   - Allow dedicated 'partner' role on public.users (never admin/staff).
--   - Add one-time hashed partner invitations, site-scoped memberships, and
--     partner branding activity logs.
-- Safety:
--   - Additive only; preserves existing VT AUTO tables, users, and vehicles.
--   - Enables RLS and revokes PUBLIC/anon/authenticated table privileges.
-- ============================================================================

-- Note: If public.users.role uses enum `user_role`, run:
--   ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'partner';
-- outside a transaction block before running the BEGIN..COMMIT block below.

BEGIN;

-- Ensure public.users.role allows 'partner' alongside 'admin' and 'staff' when stored as TEXT/VARCHAR.
DO $$
DECLARE
  constraint_name TEXT;
  col_type TEXT;
BEGIN
  SELECT data_type INTO col_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'role';

  IF col_type <> 'USER-DEFINED' THEN
    FOR constraint_name IN
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
      WHERE nsp.nspname = 'public'
        AND rel.relname = 'users'
        AND con.contype = 'c'
        AND pg_get_constraintdef(con.oid) ILIKE '%role%'
    LOOP
      EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT %I', constraint_name);
    END LOOP;

    ALTER TABLE public.users
      ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'staff', 'partner'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.white_label_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id BIGINT NOT NULL REFERENCES public.white_label_sites(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  invited_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  accepted_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wl_invitations_site_created
  ON public.white_label_invitations (site_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wl_invitations_email_status
  ON public.white_label_invitations (lower(email), status);

CREATE TABLE IF NOT EXISTS public.white_label_site_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id BIGINT NOT NULL REFERENCES public.white_label_sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'partner_manager' CHECK (role IN ('partner_manager')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  invited_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (site_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_wl_members_user_status
  ON public.white_label_site_members (user_id, status);

CREATE TABLE IF NOT EXISTS public.white_label_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id BIGINT NOT NULL REFERENCES public.white_label_sites(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wl_activity_site_created
  ON public.white_label_activity_logs (site_id, created_at DESC);

ALTER TABLE public.white_label_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.white_label_site_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.white_label_activity_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.white_label_invitations FROM PUBLIC;
REVOKE ALL ON TABLE public.white_label_site_members FROM PUBLIC;
REVOKE ALL ON TABLE public.white_label_activity_logs FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.white_label_invitations FROM anon;
    REVOKE ALL ON TABLE public.white_label_site_members FROM anon;
    REVOKE ALL ON TABLE public.white_label_activity_logs FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.white_label_invitations FROM authenticated;
    REVOKE ALL ON TABLE public.white_label_site_members FROM authenticated;
    REVOKE ALL ON TABLE public.white_label_activity_logs FROM authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE public.white_label_invitations TO service_role;
    GRANT ALL ON TABLE public.white_label_site_members TO service_role;
    GRANT ALL ON TABLE public.white_label_activity_logs TO service_role;
  END IF;
END $$;

COMMIT;
