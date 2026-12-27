-- Internal, manually confirmed Facebook posting status. No history is inferred.
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS facebook_posted boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.vehicles.facebook_posted IS 'Internal manual confirmation of a published Facebook post';
