-- =====================================================
-- Migration: Add organization_invoice_payments table
-- =====================================================
-- Date: 2026-01-02
-- Description: 
--   Creates a lightweight table to track invoice payment
--   status per organization per month/year.
--   Used for the financial monthly overview dashboard.
-- =====================================================

-- =====================================================
-- CREATE TABLE: organization_invoice_payments
-- =====================================================

CREATE TABLE IF NOT EXISTS public.organization_invoice_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisaties(id) ON DELETE CASCADE,
    month INTEGER NOT NULL CHECK (month >= 1 AND month <= 12),
    year INTEGER NOT NULL CHECK (year >= 2020 AND year <= 2100),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid')),
    updated_at TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ DEFAULT now(),
    
    -- Unique constraint: one payment record per organization per month/year
    CONSTRAINT organization_invoice_payments_unique UNIQUE (organisation_id, month, year)
);

-- =====================================================
-- INDEXES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_organization_invoice_payments_org_month_year 
ON public.organization_invoice_payments(organisation_id, year, month);

CREATE INDEX IF NOT EXISTS idx_organization_invoice_payments_status 
ON public.organization_invoice_payments(status);

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE public.organization_invoice_payments IS 
'Stores invoice payment status per organization per month/year. Used for financial monthly overview dashboard.';

COMMENT ON COLUMN public.organization_invoice_payments.organisation_id IS 
'Foreign key to organisaties table.';

COMMENT ON COLUMN public.organization_invoice_payments.month IS 
'Month number (1-12).';

COMMENT ON COLUMN public.organization_invoice_payments.year IS 
'Year (e.g., 2026).';

COMMENT ON COLUMN public.organization_invoice_payments.status IS 
'Payment status: "open" (unpaid) or "paid".';

-- =====================================================
-- RLS POLICIES
-- =====================================================

-- Enable RLS
ALTER TABLE public.organization_invoice_payments ENABLE ROW LEVEL SECURITY;

-- Policy: Admins can view all invoice payments
CREATE POLICY "Admins can view all invoice payments"
ON public.organization_invoice_payments
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE auth_user_id = auth.uid()
        AND 'admin' = ANY(role)
        AND status = 'actief'
    )
);

-- Policy: Admins can insert invoice payments
CREATE POLICY "Admins can insert invoice payments"
ON public.organization_invoice_payments
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE auth_user_id = auth.uid()
        AND 'admin' = ANY(role)
        AND status = 'actief'
    )
);

-- Policy: Admins can update invoice payments
CREATE POLICY "Admins can update invoice payments"
ON public.organization_invoice_payments
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE auth_user_id = auth.uid()
        AND 'admin' = ANY(role)
        AND status = 'actief'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users
        WHERE auth_user_id = auth.uid()
        AND 'admin' = ANY(role)
        AND status = 'actief'
    )
);

-- =====================================================
-- GRANTS
-- =====================================================

GRANT SELECT, INSERT, UPDATE ON public.organization_invoice_payments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.organization_invoice_payments TO service_role;

-- =====================================================
-- Migration Complete
-- =====================================================

