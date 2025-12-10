-- =====================================================
-- Rihlaah Booking Module - Invoice Numbering System
-- Fase: Fiscale Facturatie (Reisbureauregeling & Factuurnummering)
-- =====================================================
-- 
-- This migration sets up a fiscal-compliant invoice numbering system:
-- - Unique, sequential invoice numbers per organization (YYYY-XXXX format)
-- - Random start number (1000-5000) for first invoice of the year (privacy)
-- - Preparation of invoices table for storing snapshots (fixed amounts and dates)
-- 
-- IMPORTANT:
-- - Invoice numbers are generated per organization and year
-- - Each organization gets a random start number to prevent inference of invoice count
-- - Invoice dates and amounts are stored as snapshots for fiscal compliance
-- =====================================================

-- =====================================================
-- 1. CREATE ORGANIZATION_INVOICE_SEQUENCES TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS organization_invoice_sequences (
    organization_id UUID NOT NULL REFERENCES organisaties(id) ON DELETE CASCADE,
    year INTEGER NOT NULL,
    current_sequence INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    
    -- Composite primary key: one sequence per organization per year
    PRIMARY KEY (organization_id, year)
);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_organization_invoice_sequences_org_year 
ON organization_invoice_sequences(organization_id, year);

-- Add comment
COMMENT ON TABLE organization_invoice_sequences IS 
'Stores the current invoice sequence number per organization per year. Used to generate unique, sequential invoice numbers in YYYY-XXXX format.';

COMMENT ON COLUMN organization_invoice_sequences.current_sequence IS 
'The last issued invoice number for this organization in this year (without the year prefix).';

-- =====================================================
-- 2. UPDATE INVOICES TABLE
-- =====================================================

-- Add total_amount column (snapshot of invoice total at creation time)
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS total_amount NUMERIC DEFAULT 0;

-- Add correction_amount column (for cancellation fees on credit notes)
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS correction_amount NUMERIC DEFAULT 0;

-- Add invoice_date column (official invoice date, separate from created_at)
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS invoice_date TIMESTAMPTZ DEFAULT now();

-- Add comments
COMMENT ON COLUMN invoices.total_amount IS 
'Snapshot of the total invoice amount at the time of creation. This is a fixed value for fiscal compliance.';

COMMENT ON COLUMN invoices.correction_amount IS 
'Correction amount for credit notes (e.g., cancellation fees). Defaults to 0 for regular invoices.';

COMMENT ON COLUMN invoices.invoice_date IS 
'Official invoice date (fiscal date). Separate from created_at to allow backdating if needed.';

-- =====================================================
-- 3. CREATE FUNCTION: rpc_generate_invoice_number
-- =====================================================

-- Drop function if exists
DROP FUNCTION IF EXISTS public.rpc_generate_invoice_number(UUID, TIMESTAMPTZ) CASCADE;

CREATE OR REPLACE FUNCTION public.rpc_generate_invoice_number(
    p_organisation_id UUID,
    p_invoice_date TIMESTAMPTZ
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_year INTEGER;
    v_current_sequence INTEGER;
    v_new_sequence INTEGER;
    v_invoice_number TEXT;
    v_random_start INTEGER;
BEGIN
    -- Step 1: Determine year from invoice date
    v_year := EXTRACT(YEAR FROM p_invoice_date)::INTEGER;
    
    -- Step 2: Try to find existing sequence record for this organization and year
    SELECT current_sequence
    INTO v_current_sequence
    FROM organization_invoice_sequences
    WHERE organization_id = p_organisation_id
    AND year = v_year
    FOR UPDATE; -- Lock row to prevent concurrent access
    
    -- Step 3: Handle two scenarios
    IF v_current_sequence IS NULL THEN
        -- Scenario A: First invoice of the year - generate random start number
        -- Random number between 1000 and 5000 (inclusive)
        -- random() returns 0.0 to 1.0, so we multiply by 4001 to get 0-4001 range
        -- Then add 1000 to get 1000-5001, but we use floor to ensure max 5000
        v_random_start := 1000 + floor(random() * 4001)::INTEGER;
        
        -- Insert new record with random start number
        INSERT INTO organization_invoice_sequences (
            organization_id,
            year,
            current_sequence,
            created_at,
            updated_at
        ) VALUES (
            p_organisation_id,
            v_year,
            v_random_start,
            now(),
            now()
        );
        
        v_new_sequence := v_random_start;
    ELSE
        -- Scenario B: Existing sequence - increment by 1
        v_new_sequence := v_current_sequence + 1;
        
        -- Update record with new sequence number
        UPDATE organization_invoice_sequences
        SET 
            current_sequence = v_new_sequence,
            updated_at = now()
        WHERE organization_id = p_organisation_id
        AND year = v_year;
    END IF;
    
    -- Step 4: Format and return invoice number (YYYY-XXXX)
    v_invoice_number := v_year::TEXT || '-' || lpad(v_new_sequence::TEXT, 4, '0');
    
    RETURN v_invoice_number;
END;
$$;

COMMENT ON FUNCTION public.rpc_generate_invoice_number IS 
'Generates a unique, sequential invoice number for an organization in YYYY-XXXX format. 
For the first invoice of the year, generates a random start number between 1000-5000.
Subsequent invoices increment sequentially. Uses row-level locking to prevent duplicates.';

-- =====================================================
-- 4. CREATE FUNCTION: rpc_create_invoice
-- =====================================================

-- Drop function if exists
DROP FUNCTION IF EXISTS public.rpc_create_invoice(
    UUID, 
    TEXT, 
    NUMERIC, 
    NUMERIC,
    TIMESTAMPTZ
) CASCADE;

CREATE OR REPLACE FUNCTION public.rpc_create_invoice(
    p_booking_id UUID,
    p_type TEXT DEFAULT 'invoice',
    p_total_amount NUMERIC DEFAULT NULL,
    p_correction_amount NUMERIC DEFAULT 0,
    p_invoice_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    booking_id UUID,
    invoice_number TEXT,
    type TEXT,
    total_amount NUMERIC,
    correction_amount NUMERIC,
    invoice_date TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_organisation_id UUID;
    v_booking_number TEXT;
    v_booking_total_amount NUMERIC;
    v_invoice_number TEXT;
    v_final_invoice_date TIMESTAMPTZ;
    v_final_total_amount NUMERIC;
    v_new_invoice_id UUID;
BEGIN
    -- Step 1: Get organisation_id and booking_number from booking
    SELECT 
        organisation_id,
        booking_number,
        total_amount
    INTO 
        v_organisation_id,
        v_booking_number,
        v_booking_total_amount
    FROM bookings
    WHERE id = p_booking_id;
    
    -- Validate booking exists
    IF v_organisation_id IS NULL THEN
        RAISE EXCEPTION 'Booking % not found', p_booking_id;
    END IF;
    
    -- Step 2: Determine invoice_date
    -- Use provided date, or NOW() if not provided
    IF p_invoice_date IS NOT NULL THEN
        v_final_invoice_date := p_invoice_date;
    ELSE
        v_final_invoice_date := now();
    END IF;
    
    -- Step 3: Generate invoice number using rpc_generate_invoice_number
    v_invoice_number := rpc_generate_invoice_number(v_organisation_id, v_final_invoice_date);
    
    -- Step 4: Determine total_amount
    -- If p_total_amount is provided, use it; otherwise use booking total_amount (only for type 'invoice')
    IF p_total_amount IS NOT NULL THEN
        v_final_total_amount := p_total_amount;
    ELSIF p_type = 'invoice' THEN
        -- For invoices, use booking total_amount if not provided
        v_final_total_amount := COALESCE(v_booking_total_amount, 0);
    ELSE
        -- For credit notes, default to 0 if not provided
        v_final_total_amount := 0;
    END IF;
    
    -- Step 5: Insert invoice record
    INSERT INTO invoices (
        booking_id,
        invoice_number,
        type,
        total_amount,
        correction_amount,
        invoice_date,
        created_at,
        updated_at
    ) VALUES (
        p_booking_id,
        v_invoice_number,
        p_type,
        v_final_total_amount,
        p_correction_amount,
        v_final_invoice_date,
        now(),
        now()
    )
    RETURNING invoices.id INTO v_new_invoice_id;
    
    -- Step 6: Return the new invoice object
    RETURN QUERY
    SELECT 
        i.id,
        i.booking_id,
        i.invoice_number,
        i.type,
        i.total_amount,
        i.correction_amount,
        i.invoice_date,
        i.created_at,
        i.updated_at
    FROM invoices i
    WHERE i.id = v_new_invoice_id;
END;
$$;

COMMENT ON FUNCTION public.rpc_create_invoice IS 
'Creates a new invoice or credit note for a booking with a fiscal-compliant invoice number.
Automatically generates invoice number using rpc_generate_invoice_number.
If total_amount is not provided, uses booking total_amount for invoices (defaults to 0 for credit notes).
Invoice date defaults to NOW() if not provided.';

-- =====================================================
-- 5. ENABLE RLS ON organization_invoice_sequences
-- =====================================================

ALTER TABLE organization_invoice_sequences ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Service role can access all sequences
CREATE POLICY "organization_invoice_sequences_service_role"
ON organization_invoice_sequences
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- RLS Policy: Authenticated users can only access sequences for their organization
CREATE POLICY "organization_invoice_sequences_authenticated"
ON organization_invoice_sequences
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM users u
        WHERE u.auth_user_id = auth.uid()
        AND u.organisatie_id = organization_invoice_sequences.organization_id
    )
);

-- Note: INSERT and UPDATE should only be done via the RPC functions (SECURITY DEFINER)
-- Regular users should not directly modify sequences

-- =====================================================
-- 6. CREATE TRIGGER FOR updated_at ON organization_invoice_sequences
-- =====================================================

CREATE OR REPLACE FUNCTION update_organization_invoice_sequences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER organization_invoice_sequences_updated_at_trigger
BEFORE UPDATE ON organization_invoice_sequences
FOR EACH ROW
EXECUTE FUNCTION update_organization_invoice_sequences_updated_at();

-- =====================================================
-- 7. VALIDATION: Ensure p_type is valid
-- =====================================================

-- The function already validates p_type through the invoices table CHECK constraint
-- But we can add an explicit check in the function for better error messages
-- (This is handled by the table constraint, but we add a check for clarity)

-- Note: The invoices table already has a CHECK constraint on type: 
-- CHECK (type IN ('invoice', 'credit_note'))
-- So invalid types will be rejected at the database level

