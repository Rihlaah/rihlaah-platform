-- =====================================================
-- Rihlaah Booking Module - Automatic Invoice Creation
-- Fase: Invoice Automation (Triggers)
-- =====================================================
-- 
-- This migration adds a database trigger that automatically creates
-- an invoice when a booking status changes to 'confirmed'.
-- 
-- IMPORTANT:
-- - Trigger fires AFTER UPDATE on bookings table
-- - Only creates invoice if status changes from non-confirmed to confirmed
-- - Prevents duplicate invoices (checks if invoice already exists)
-- - Works for both Stripe webhook confirmations and manual confirmations
-- =====================================================

-- =====================================================
-- 1. CREATE TRIGGER FUNCTION
-- =====================================================

-- Drop function if exists
DROP FUNCTION IF EXISTS public.trg_create_invoice_on_confirm() CASCADE;

CREATE OR REPLACE FUNCTION public.trg_create_invoice_on_confirm()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_invoice_exists BOOLEAN;
BEGIN
    -- Check if booking status changed to 'confirmed'
    -- AND old status was NOT 'confirmed' (status transition)
    -- AND no invoice exists yet for this booking
    IF NEW.booking_status = 'confirmed' 
       AND (OLD.booking_status IS NULL OR OLD.booking_status != 'confirmed')
       AND NOT EXISTS (
           SELECT 1 
           FROM invoices 
           WHERE booking_id = NEW.id 
           AND type = 'invoice'
       ) THEN
        
        -- Create invoice using rpc_create_invoice
        -- Use booking.created_at as invoice_date for historical accuracy
        PERFORM public.rpc_create_invoice(
            p_booking_id := NEW.id,
            p_type := 'invoice',
            p_total_amount := NULL, -- Will use booking.total_amount
            p_correction_amount := 0,
            p_invoice_date := NEW.created_at -- Use booking creation date
        );
        
        RAISE NOTICE 'Invoice automatically created for booking % (status: % -> %)', 
            NEW.id, OLD.booking_status, NEW.booking_status;
    END IF;
    
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.trg_create_invoice_on_confirm IS 
'Trigger function that automatically creates an invoice when a booking status changes to confirmed.
Prevents duplicate invoices by checking if an invoice already exists for the booking.
Uses booking.created_at as invoice_date for historical accuracy.';

-- =====================================================
-- 2. CREATE TRIGGER
-- =====================================================

-- Drop trigger if exists
DROP TRIGGER IF EXISTS trigger_create_invoice_on_confirm ON bookings;

-- Create trigger
CREATE TRIGGER trigger_create_invoice_on_confirm
AFTER UPDATE ON bookings
FOR EACH ROW
WHEN (
    -- Only fire when status changes to 'confirmed'
    NEW.booking_status = 'confirmed' 
    AND (OLD.booking_status IS NULL OR OLD.booking_status != 'confirmed')
)
EXECUTE FUNCTION public.trg_create_invoice_on_confirm();

COMMENT ON TRIGGER trigger_create_invoice_on_confirm ON bookings IS 
'Automatically creates an invoice when a booking is confirmed.
Fires after UPDATE on bookings table when status changes to confirmed.';

-- =====================================================
-- 3. NOTES
-- =====================================================

-- This trigger will fire for:
-- 1. Stripe webhook confirmations (via rpc_process_checkout_session_completed)
-- 2. Manual confirmations (via organizer dashboard)
-- 3. Any other code path that updates booking_status to 'confirmed'
--
-- The trigger uses SECURITY DEFINER to ensure it has permissions to:
-- - Call rpc_create_invoice
-- - Access organization_invoice_sequences table
-- - Insert into invoices table
--
-- The WHEN clause ensures the trigger only fires on actual status transitions,
-- not on every UPDATE to the bookings table.

