-- =====================================================
-- Rihlaah Booking Module - Invoices Table
-- Fase: Invoice Management
-- =====================================================
-- 
-- This migration creates the invoices table for
-- managing invoices per booking.
-- 
-- IMPORTANT:
-- - One invoice per booking (unique constraint)
-- - Invoice number defaults to booking_number
-- - RLS policies ensure organizers can only access their own invoices
-- =====================================================

-- =====================================================
-- 1. CREATE INVOICES TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    invoice_number TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- =====================================================
-- 2. CREATE INDEXES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_invoices_booking_id ON invoices(booking_id);
CREATE INDEX IF NOT EXISTS idx_invoices_invoice_number ON invoices(invoice_number);

-- =====================================================
-- 3. ENABLE RLS
-- =====================================================

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 4. RLS POLICIES
-- =====================================================

-- SELECT: authenticated users can read invoices for bookings of their organisation
CREATE POLICY "invoices_select_authenticated"
ON invoices
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM bookings b
    INNER JOIN users u ON u.organisatie_id = b.organisation_id
    WHERE u.auth_user_id = auth.uid()
    AND b.id = invoices.booking_id
  )
);

-- SELECT: service_role can read all invoices
CREATE POLICY "invoices_select_service_role"
ON invoices
FOR SELECT
TO service_role
USING (true);

-- INSERT: authenticated users can create invoices for bookings of their organisation
CREATE POLICY "invoices_insert_authenticated"
ON invoices
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM bookings b
    INNER JOIN users u ON u.organisatie_id = b.organisation_id
    WHERE u.auth_user_id = auth.uid()
    AND b.id = invoices.booking_id
  )
);

-- INSERT: service_role can create all invoices
CREATE POLICY "invoices_insert_service_role"
ON invoices
FOR INSERT
TO service_role
WITH CHECK (true);

-- UPDATE: authenticated users can update invoices for bookings of their organisation
CREATE POLICY "invoices_update_authenticated"
ON invoices
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM bookings b
    INNER JOIN users u ON u.organisatie_id = b.organisation_id
    WHERE u.auth_user_id = auth.uid()
    AND b.id = invoices.booking_id
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM bookings b
    INNER JOIN users u ON u.organisatie_id = b.organisation_id
    WHERE u.auth_user_id = auth.uid()
    AND b.id = invoices.booking_id
  )
);

-- UPDATE: service_role can update all invoices
CREATE POLICY "invoices_update_service_role"
ON invoices
FOR UPDATE
TO service_role
USING (true)
WITH CHECK (true);

-- =====================================================
-- 5. CREATE TRIGGER FOR updated_at
-- =====================================================

CREATE OR REPLACE FUNCTION update_invoices_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER invoices_updated_at_trigger
BEFORE UPDATE ON invoices
FOR EACH ROW
EXECUTE FUNCTION update_invoices_updated_at();

