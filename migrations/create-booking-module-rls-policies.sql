-- =====================================================
-- Rihlaah Booking Module - RLS Policies
-- Fase 1.2: Row Level Security Policies
-- =====================================================
-- 
-- This migration creates RLS policies for all booking
-- module tables following multi-tenant security model.
-- 
-- IMPORTANT:
-- - All tables have RLS enabled
-- - All policies are explicit (no permissive)
-- - Multi-tenant: users can only access their own organisation's data
-- - service_role can access everything
-- =====================================================

-- =====================================================
-- 1. ENABLE RLS ON ALL TABLES
-- =====================================================

ALTER TABLE organization_booking_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_booking_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_pilgrims ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_notes ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 2. ORGANIZATION_BOOKING_SETTINGS POLICIES
-- =====================================================

-- SELECT: anon (public booking page), authenticated (own org), service_role
CREATE POLICY "organization_booking_settings_select_anon"
ON organization_booking_settings
FOR SELECT
TO anon
USING (true);

CREATE POLICY "organization_booking_settings_select_authenticated"
ON organization_booking_settings
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = organization_booking_settings.organisatie_id
  )
);

CREATE POLICY "organization_booking_settings_select_service_role"
ON organization_booking_settings
FOR SELECT
TO service_role
USING (true);

-- INSERT: authenticated (own org), service_role
CREATE POLICY "organization_booking_settings_insert_authenticated"
ON organization_booking_settings
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = organization_booking_settings.organisatie_id
  )
);

CREATE POLICY "organization_booking_settings_insert_service_role"
ON organization_booking_settings
FOR INSERT
TO service_role
WITH CHECK (true);

-- UPDATE: authenticated (own org), service_role
CREATE POLICY "organization_booking_settings_update_authenticated"
ON organization_booking_settings
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = organization_booking_settings.organisatie_id
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = organization_booking_settings.organisatie_id
  )
);

CREATE POLICY "organization_booking_settings_update_service_role"
ON organization_booking_settings
FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

-- DELETE: authenticated (own org), service_role
CREATE POLICY "organization_booking_settings_delete_authenticated"
ON organization_booking_settings
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = organization_booking_settings.organisatie_id
  )
);

CREATE POLICY "organization_booking_settings_delete_service_role"
ON organization_booking_settings
FOR DELETE
TO service_role
USING (true);

-- =====================================================
-- 3. TRIP_BOOKING_SETTINGS POLICIES
-- =====================================================

-- SELECT: anon (public booking page), authenticated (own org), service_role
CREATE POLICY "trip_booking_settings_select_anon"
ON trip_booking_settings
FOR SELECT
TO anon
USING (true);

CREATE POLICY "trip_booking_settings_select_authenticated"
ON trip_booking_settings
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN trips t ON t.id = trip_booking_settings.trip_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = t.organisatie_id
  )
);

CREATE POLICY "trip_booking_settings_select_service_role"
ON trip_booking_settings
FOR SELECT
TO service_role
USING (true);

-- INSERT: authenticated (own org), service_role
CREATE POLICY "trip_booking_settings_insert_authenticated"
ON trip_booking_settings
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN trips t ON t.id = trip_booking_settings.trip_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = t.organisatie_id
  )
);

CREATE POLICY "trip_booking_settings_insert_service_role"
ON trip_booking_settings
FOR INSERT
TO service_role
WITH CHECK (true);

-- UPDATE: authenticated (own org), service_role
CREATE POLICY "trip_booking_settings_update_authenticated"
ON trip_booking_settings
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN trips t ON t.id = trip_booking_settings.trip_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = t.organisatie_id
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN trips t ON t.id = trip_booking_settings.trip_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = t.organisatie_id
  )
);

CREATE POLICY "trip_booking_settings_update_service_role"
ON trip_booking_settings
FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

-- DELETE: authenticated (own org), service_role
CREATE POLICY "trip_booking_settings_delete_authenticated"
ON trip_booking_settings
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN trips t ON t.id = trip_booking_settings.trip_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = t.organisatie_id
  )
);

CREATE POLICY "trip_booking_settings_delete_service_role"
ON trip_booking_settings
FOR DELETE
TO service_role
USING (true);

-- =====================================================
-- 4. BOOKINGS POLICIES
-- =====================================================

-- SELECT: authenticated (own org), service_role (anon NO)
CREATE POLICY "bookings_select_authenticated"
ON bookings
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = bookings.organisation_id
  )
);

CREATE POLICY "bookings_select_service_role"
ON bookings
FOR SELECT
TO service_role
USING (true);

-- INSERT: service_role only (via backend API)
CREATE POLICY "bookings_insert_service_role"
ON bookings
FOR INSERT
TO service_role
WITH CHECK (true);

-- UPDATE: authenticated (own org), service_role
CREATE POLICY "bookings_update_authenticated"
ON bookings
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = bookings.organisation_id
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = bookings.organisation_id
  )
);

CREATE POLICY "bookings_update_service_role"
ON bookings
FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

-- DELETE: authenticated (own org), service_role
CREATE POLICY "bookings_delete_authenticated"
ON bookings
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = bookings.organisation_id
  )
);

CREATE POLICY "bookings_delete_service_role"
ON bookings
FOR DELETE
TO service_role
USING (true);

-- =====================================================
-- 5. BOOKING_PILGRIMS POLICIES
-- =====================================================

-- SELECT: authenticated (own org), service_role (anon NO)
CREATE POLICY "booking_pilgrims_select_authenticated"
ON booking_pilgrims
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_pilgrims.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
);

CREATE POLICY "booking_pilgrims_select_service_role"
ON booking_pilgrims
FOR SELECT
TO service_role
USING (true);

-- INSERT: service_role only (via backend API)
CREATE POLICY "booking_pilgrims_insert_service_role"
ON booking_pilgrims
FOR INSERT
TO service_role
WITH CHECK (true);

-- UPDATE: authenticated (own org), service_role
CREATE POLICY "booking_pilgrims_update_authenticated"
ON booking_pilgrims
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_pilgrims.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_pilgrims.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
);

CREATE POLICY "booking_pilgrims_update_service_role"
ON booking_pilgrims
FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

-- DELETE: authenticated (own org), service_role
CREATE POLICY "booking_pilgrims_delete_authenticated"
ON booking_pilgrims
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_pilgrims.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
);

CREATE POLICY "booking_pilgrims_delete_service_role"
ON booking_pilgrims
FOR DELETE
TO service_role
USING (true);

-- =====================================================
-- 6. BOOKING_PAYMENTS POLICIES
-- =====================================================

-- SELECT: authenticated (own org), service_role (anon NO)
CREATE POLICY "booking_payments_select_authenticated"
ON booking_payments
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_payments.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
);

CREATE POLICY "booking_payments_select_service_role"
ON booking_payments
FOR SELECT
TO service_role
USING (true);

-- INSERT: service_role only (Stripe webhook & backend API)
CREATE POLICY "booking_payments_insert_service_role"
ON booking_payments
FOR INSERT
TO service_role
WITH CHECK (true);

-- UPDATE: service_role only
CREATE POLICY "booking_payments_update_service_role"
ON booking_payments
FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

-- DELETE: service_role only
CREATE POLICY "booking_payments_delete_service_role"
ON booking_payments
FOR DELETE
TO service_role
USING (true);

-- =====================================================
-- 7. BOOKING_NOTES POLICIES
-- =====================================================

-- SELECT: authenticated (own org), service_role (anon NO)
CREATE POLICY "booking_notes_select_authenticated"
ON booking_notes
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_notes.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
);

CREATE POLICY "booking_notes_select_service_role"
ON booking_notes
FOR SELECT
TO service_role
USING (true);

-- INSERT: authenticated (own org), service_role
CREATE POLICY "booking_notes_insert_authenticated"
ON booking_notes
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_notes.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
  AND booking_notes.user_id = (
    SELECT u.id FROM users u WHERE u.auth_user_id = auth.uid()
  )
);

CREATE POLICY "booking_notes_insert_service_role"
ON booking_notes
FOR INSERT
TO service_role
WITH CHECK (true);

-- UPDATE: authenticated (own org), service_role
CREATE POLICY "booking_notes_update_authenticated"
ON booking_notes
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_notes.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_notes.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
);

CREATE POLICY "booking_notes_update_service_role"
ON booking_notes
FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

-- DELETE: authenticated (own org), service_role
CREATE POLICY "booking_notes_delete_authenticated"
ON booking_notes
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM users u
    INNER JOIN bookings b ON b.id = booking_notes.booking_id
    WHERE u.auth_user_id = auth.uid()
    AND u.organisatie_id = b.organisation_id
  )
);

CREATE POLICY "booking_notes_delete_service_role"
ON booking_notes
FOR DELETE
TO service_role
USING (true);

-- =====================================================
-- END OF RLS POLICIES
-- =====================================================

