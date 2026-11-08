-- ================================================================
-- ROAD RESCUE SYSTEM: OPENSTREETMAP (OSM) BUSINESS INTEGRATION
-- ================================================================
-- MIGRATION: 20261023_osm_business_integration.sql
-- DESCRIPTION:
--   1. Adds canonical 'osm_id' column to public.service_providers with format constraint.
--   2. Adds canonical 'osm_id' column to public.provider_applications with format constraint.
--   3. Adds a case-insensitive unique partial index on LOWER(osm_id) to prevent duplicate claims.
--   4. Creates secure RPC public.link_provider_osm_id(p_osm_id text, p_provider_id uuid DEFAULT NULL)
--      with strict authorization (no arbitrary fallback for administrators).
--   5. Updates public.admin_approve_provider_application to preserve its exact signature,
--      security checks, coordinate validations, and atomic workflow while propagating osm_id.
--
-- EXECUTION INSTRUCTIONS:
--   Copy and paste this entire script into your Supabase SQL Editor and run it.
--   Do not run automated remote SQL. Review each statement.
-- ================================================================

-- ── 1. CANONICAL osm_id ON public.service_providers ────────────
ALTER TABLE public.service_providers 
ADD COLUMN IF NOT EXISTS osm_id text;

-- Format constraint: Must be lowercase 'node/<id>', 'way/<id>', or 'relation/<id>' (or NULL for existing providers)
ALTER TABLE public.service_providers 
DROP CONSTRAINT IF EXISTS check_service_providers_osm_id_format;

ALTER TABLE public.service_providers 
ADD CONSTRAINT check_service_providers_osm_id_format 
CHECK (osm_id IS NULL OR osm_id ~ '^(node|way|relation)/[0-9]+$');

-- Partial Unique Index on LOWER(osm_id): Guarantees case-insensitive uniqueness across active claims while permitting NULLs
CREATE UNIQUE INDEX IF NOT EXISTS idx_service_providers_osm_id_unique 
ON public.service_providers (LOWER(osm_id)) 
WHERE osm_id IS NOT NULL;


-- ── 2. CANONICAL osm_id ON public.provider_applications ────────
ALTER TABLE public.provider_applications 
ADD COLUMN IF NOT EXISTS osm_id text;

-- Format constraint on provider applications
ALTER TABLE public.provider_applications 
DROP CONSTRAINT IF EXISTS check_provider_applications_osm_id_format;

ALTER TABLE public.provider_applications 
ADD CONSTRAINT check_provider_applications_osm_id_format 
CHECK (osm_id IS NULL OR osm_id ~ '^(node|way|relation)/[0-9]+$');


-- ── 3. SECURE RPC: LINK OR UNLINK PROVIDER OSM IDENTITY ────────
-- Allows only the authenticated provider station owner (or an administrator specifying
-- an explicit p_provider_id) to link or unlink an OpenStreetMap business listing.
-- Never assigns an arbitrary provider station to an administrator.
CREATE OR REPLACE FUNCTION public.link_provider_osm_id(
  p_osm_id text,
  p_provider_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_provider_id uuid;
  v_own_provider_id uuid;
  v_cleaned_osm text;
BEGIN
  -- 1. Identify target provider station
  IF public.is_admin() THEN
    IF p_provider_id IS NULL THEN
      RAISE EXCEPTION 'Provider ID Required: Administrators must pass p_provider_id when linking an OSM listing for a provider station.'
        USING ERRCODE = '22023';
    END IF;
    v_provider_id := p_provider_id;
  ELSE
    -- Non-admin caller: must be a registered provider station owner
    v_own_provider_id := public.get_provider_id();
    IF v_own_provider_id IS NULL THEN
      RAISE EXCEPTION 'Access Denied: You must be a verified service provider to link an OpenStreetMap identity.'
        USING ERRCODE = '42501';
    END IF;

    -- If non-admin supplied an explicit p_provider_id, ensure it matches their own station
    IF p_provider_id IS NOT NULL AND p_provider_id != v_own_provider_id THEN
      RAISE EXCEPTION 'Access Denied: Providers may only link their own station.'
        USING ERRCODE = '42501';
    END IF;

    v_provider_id := v_own_provider_id;
  END IF;

  -- 2. Verify provider record exists
  IF NOT EXISTS (SELECT 1 FROM public.service_providers WHERE id = v_provider_id) THEN
    RAISE EXCEPTION 'Service provider not found with ID %.', v_provider_id
      USING ERRCODE = 'P0002';
  END IF;

  -- 3. Normalize input (lowercase canonical format)
  v_cleaned_osm := NULLIF(LOWER(TRIM(p_osm_id)), '');

  IF v_cleaned_osm IS NOT NULL THEN
    -- Canonical format enforcement: node/<id>, way/<id>, or relation/<id> in lowercase
    IF v_cleaned_osm !~ '^(node|way|relation)/[0-9]+$' THEN
      RAISE EXCEPTION 'Invalid OSM ID format: "%". Must follow canonical lowercase format "node/<id>", "way/<id>", or "relation/<id>".', v_cleaned_osm
        USING ERRCODE = '22023';
    END IF;

    -- Case-insensitive uniqueness check: Prevent claiming another provider's listing
    IF EXISTS (
      SELECT 1 FROM public.service_providers 
      WHERE LOWER(osm_id) = v_cleaned_osm AND id != v_provider_id
    ) THEN
      RAISE EXCEPTION 'Conflict: The OpenStreetMap listing "%" is already linked to another registered service provider.', v_cleaned_osm
        USING ERRCODE = '23505';
    END IF;
  END IF;

  -- 4. Atomically update provider station record
  UPDATE public.service_providers
  SET osm_id = v_cleaned_osm,
      updated_at = now()
  WHERE id = v_provider_id;

  -- 5. If provider has a corresponding application, sync osm_id for audit consistency
  UPDATE public.provider_applications
  SET osm_id = v_cleaned_osm,
      updated_at = now()
  WHERE applicant_id = (SELECT user_id FROM public.service_providers WHERE id = v_provider_id);

  RETURN jsonb_build_object(
    'success', true,
    'provider_id', v_provider_id,
    'osm_id', v_cleaned_osm,
    'message', CASE 
      WHEN v_cleaned_osm IS NOT NULL THEN 'OpenStreetMap identity linked successfully.'
      ELSE 'OpenStreetMap identity unlinked.'
    END
  );
END;
$$;

-- Secure execution permissions
REVOKE EXECUTE ON FUNCTION public.link_provider_osm_id(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_provider_osm_id(text, uuid) TO authenticated;


-- ── 4. PRESERVED ADMINISTRATIVE APPROVAL RPC (WITH OSM PROPAGATION) ────
-- Preserves the exact signature, behavior, coordinate checks, and error codes
-- of public.admin_approve_provider_application while propagating canonical osm_id.
CREATE OR REPLACE FUNCTION public.admin_approve_provider_application(
  p_application_id uuid,
  p_verified_latitude double precision DEFAULT NULL,
  p_verified_longitude double precision DEFAULT NULL,
  p_admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_app public.provider_applications%ROWTYPE;
  v_new_provider_id uuid;
  v_effective_lat double precision;
  v_effective_lng double precision;
  v_cleaned_osm text;
BEGIN
  -- 1. Strict Administrator Authorization Check
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access Denied: Only administrators can approve provider applications.'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Lock application row for transactional update
  SELECT * INTO v_app
  FROM public.provider_applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found with ID %', p_application_id
      USING ERRCODE = 'P0002';
  END IF;

  -- 3. State validation: Must be 'Submitted' or 'Under Review'
  IF v_app.status NOT IN ('Submitted', 'Under Review') THEN
    RAISE EXCEPTION 'Cannot approve application in status %', v_app.status
      USING ERRCODE = '22023';
  END IF;

  -- 4. Check that applicant is not already registered in service_providers
  IF EXISTS (SELECT 1 FROM public.service_providers WHERE user_id = v_app.applicant_id) THEN
    RAISE EXCEPTION 'Applicant % is already registered as an active service provider.', v_app.applicant_id
      USING ERRCODE = '23505';
  END IF;

  -- 5. Determine verified operating coordinates (hardened against NULLs, NaN, and Infinity)
  v_effective_lat := COALESCE(p_verified_latitude, v_app.latitude);
  v_effective_lng := COALESCE(p_verified_longitude, v_app.longitude);

  IF v_effective_lat IS NULL 
     OR v_effective_lng IS NULL 
     OR v_effective_lat::text IN ('NaN', 'Infinity', '-Infinity')
     OR v_effective_lng::text IN ('NaN', 'Infinity', '-Infinity')
     OR v_effective_lat NOT BETWEEN -90.0 AND 90.0 
     OR v_effective_lng NOT BETWEEN -180.0 AND 180.0 THEN
    RAISE EXCEPTION 'Invalid provider coordinates: lat %, lng %', v_effective_lat, v_effective_lng
      USING ERRCODE = '22023';
  END IF;

  -- 6. Normalize and validate applicant's OSM ID (if provided)
  v_cleaned_osm := NULLIF(LOWER(TRIM(v_app.osm_id)), '');
  IF v_cleaned_osm IS NOT NULL THEN
    -- Canonical format enforcement: node/<id>, way/<id>, or relation/<id> in lowercase
    IF v_cleaned_osm !~ '^(node|way|relation)/[0-9]+$' THEN
      RAISE EXCEPTION 'Invalid OSM ID format "%" on application. Must follow canonical format "node/<id>", "way/<id>", or "relation/<id>".', v_cleaned_osm
        USING ERRCODE = '22023';
    END IF;

    -- Case-insensitive uniqueness check: Prevent claiming an already-linked OSM listing
    IF EXISTS (
      SELECT 1 FROM public.service_providers 
      WHERE LOWER(osm_id) = v_cleaned_osm
    ) THEN
      RAISE EXCEPTION 'Conflict: The OpenStreetMap listing "%" is already linked to another registered service provider.', v_cleaned_osm
        USING ERRCODE = '23505';
    END IF;
  END IF;

  -- 7. Promote profile role to 'provider'
  UPDATE public.profiles
  SET role = 'provider'
  WHERE id = v_app.applicant_id;

  -- 8. Insert official provider record into public.service_providers
  INSERT INTO public.service_providers (
    user_id,
    name,
    phone,
    service_types,
    latitude,
    longitude,
    address,
    is_available,
    rating,
    osm_id
  ) VALUES (
    v_app.applicant_id,
    v_app.business_name,
    v_app.contact_phone,
    v_app.service_types,
    v_effective_lat,
    v_effective_lng,
    v_app.operating_address,
    true,
    5.00,
    v_cleaned_osm
  )
  RETURNING id INTO v_new_provider_id;

  -- 9. Mark application as 'Approved'
  UPDATE public.provider_applications
  SET status = 'Approved',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      latitude = v_effective_lat,
      longitude = v_effective_lng,
      admin_notes = COALESCE(p_admin_notes, admin_notes),
      updated_at = now()
  WHERE id = p_application_id;

  RETURN jsonb_build_object(
    'success', true,
    'application_id', p_application_id,
    'provider_id', v_new_provider_id,
    'applicant_id', v_app.applicant_id,
    'osm_id', v_cleaned_osm,
    'status', 'Approved'
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_approve_provider_application(uuid, double precision, double precision, text) 
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_provider_application(uuid, double precision, double precision, text) 
  TO authenticated;

-- ================================================================
-- VERIFICATION QUERY
-- Run this check after executing the migration above:
--   SELECT id, name, osm_id, is_available FROM public.service_providers;
-- ================================================================
