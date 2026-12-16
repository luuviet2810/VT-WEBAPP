-- Rollback for Migration 048: Remove invitation PIN columns
BEGIN;

ALTER TABLE public.white_label_invitations
  DROP COLUMN IF EXISTS pin_attempts,
  DROP COLUMN IF EXISTS pin_hash;

COMMIT;
