-- ============================================================
-- VT AUTO — Pre-Cutover SQL Patch for Target Supabase (yagemqvxkgowmjemzxzo)
-- Purpose: Align public_vehicle_images view with public_vehicles by
--          excluding BOTH 'sold' and 'deposited' vehicles.
--
-- Note: Do NOT execute automatically here — prepared for DB operator (ChatGPT)
--       to apply on Supabase yagemqvxkgowmjemzxzo before final verification.
-- ============================================================

BEGIN;

CREATE OR REPLACE VIEW public."public_vehicle_images" AS
SELECT
  i.id,
  i.vehicle_id,
  i.url,
  i.thumbnail,
  i.sort_order
FROM public.vehicle_images i
JOIN public.vehicles v ON v.id = i.vehicle_id
WHERE i.category = 'website'::text
  AND v.is_public = true
  AND v.status <> 'sold'::public."vehicle_status"
  AND v.status <> 'deposited'::public."vehicle_status";

ALTER VIEW public."public_vehicle_images" SET (security_invoker = true);

REVOKE ALL ON public."public_vehicle_images" FROM anon, authenticated;

COMMIT;
