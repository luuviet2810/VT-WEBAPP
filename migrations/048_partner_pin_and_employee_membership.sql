-- ============================================================================
-- VT AUTO — Migration 048: Invitation Activation PIN & Independent Site Membership
-- Purpose:
--   - Add separate activation PIN hash and brute-force attempt counter on
--     public.white_label_invitations so new partner account activation requires
--     both the single-use invitation link and a separate 6-digit PIN.
--   - Website membership permissions in public.white_label_site_members remain
--     independent of public.users.role (supporting both 'partner' and 'staff').
-- Safety:
--   - Additive only; preserves existing rows, users, roles, and passwords.
-- ============================================================================

BEGIN;

ALTER TABLE public.white_label_invitations
  ADD COLUMN IF NOT EXISTS pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS pin_attempts INTEGER NOT NULL DEFAULT 0;

COMMIT;
