-- Partner Email Allowlist + OTP Activation & Password Reset
ALTER TABLE public.white_label_invitations
  ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'activation';

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_wl_invitations_site_email_purpose_status
  ON public.white_label_invitations (site_id, lower(email), purpose, status);
