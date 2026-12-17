-- Non-destructive branding fields for primary VT AUTO website_settings row (id = 1)
ALTER TABLE public."website_settings"
  ADD COLUMN IF NOT EXISTS "site_name" text NOT NULL DEFAULT 'VT AUTO'::text,
  ADD COLUMN IF NOT EXISTS "slogan" text NOT NULL DEFAULT 'Xe cũ chất lượng tại Hàn Quốc'::text,
  ADD COLUMN IF NOT EXISTS "logo_url" text NOT NULL DEFAULT ''::text,
  ADD COLUMN IF NOT EXISTS "logo_height" integer NOT NULL DEFAULT 48,
  ADD COLUMN IF NOT EXISTS "zalo_url" text NOT NULL DEFAULT ''::text,
  ADD COLUMN IF NOT EXISTS "social_title" text NOT NULL DEFAULT 'VT AUTO — Xe cũ Hàn Quốc'::text,
  ADD COLUMN IF NOT EXISTS "social_description" text NOT NULL DEFAULT 'Chuyên mua bán ô tô đã qua sử dụng uy tín tại Hàn Quốc'::text;
