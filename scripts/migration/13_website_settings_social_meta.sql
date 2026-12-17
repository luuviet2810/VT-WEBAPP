-- Non-destructive social sharing image and favicon fields for primary VT AUTO website_settings row (id = 1)
ALTER TABLE public."website_settings"
  ADD COLUMN IF NOT EXISTS "social_image_url" text NOT NULL DEFAULT ''::text,
  ADD COLUMN IF NOT EXISTS "favicon_url" text NOT NULL DEFAULT ''::text;
