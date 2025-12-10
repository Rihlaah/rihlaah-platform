-- =====================================================
-- Add Credit Notes Support to Invoices
-- =====================================================
-- This migration adds support for credit notes by:
-- 1. Adding a 'type' column to invoices table
-- 2. Removing the UNIQUE constraint on booking_id to allow multiple invoices/credit notes per booking
-- 3. Updating booking_payments to support 'refund' payment_type
-- =====================================================

-- =====================================================
-- 1. UPDATE INVOICES TABLE
-- =====================================================

-- Add 'type' column to invoices
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'invoice'
CHECK (type IN ('invoice', 'credit_note'));

-- Remove UNIQUE constraint on booking_id to allow multiple invoices/credit notes per booking
ALTER TABLE invoices
DROP CONSTRAINT IF EXISTS invoices_booking_id_key;

-- Update invoice_number to allow duplicates (since credit notes can have different numbering)
-- Note: We keep the index for performance, but remove uniqueness
DROP INDEX IF EXISTS idx_invoices_invoice_number;
CREATE INDEX IF NOT EXISTS idx_invoices_invoice_number ON invoices(invoice_number);

-- Add index on type for filtering
CREATE INDEX IF NOT EXISTS idx_invoices_type ON invoices(type);

-- =====================================================
-- 2. UPDATE BOOKING_PAYMENTS TABLE
-- =====================================================

-- Add 'refund' to payment_type CHECK constraint
-- First, drop the existing constraint
ALTER TABLE booking_payments
DROP CONSTRAINT IF EXISTS booking_payments_payment_type_check;

-- Add new constraint that includes 'refund'
ALTER TABLE booking_payments
ADD CONSTRAINT booking_payments_payment_type_check
CHECK (payment_type IN ('full', 'deposit', 'remainder', 'refund'));

-- Add description column to booking_payments for refund reasons
ALTER TABLE booking_payments
ADD COLUMN IF NOT EXISTS description TEXT;

-- Add index on payment_type for filtering
CREATE INDEX IF NOT EXISTS idx_booking_payments_payment_type ON booking_payments(payment_type);

-- =====================================================
-- 3. UPDATE RLS POLICIES (if needed)
-- =====================================================

-- RLS policies should already work since they check via bookings table
-- No changes needed here

-- =====================================================
-- 4. COMMENTS
-- =====================================================

COMMENT ON COLUMN invoices.type IS 'Type of invoice: invoice (default) or credit_note';
COMMENT ON COLUMN booking_payments.payment_type IS 'Type of payment: full, deposit, remainder, or refund';
COMMENT ON COLUMN booking_payments.description IS 'Optional description for the payment (e.g., refund reason)';

