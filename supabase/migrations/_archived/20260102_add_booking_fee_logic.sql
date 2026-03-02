-- =====================================================
-- Migration: Add Booking Fee Logic via Database Trigger
-- =====================================================
-- Date: 2026-01-02
-- Description: 
--   Adds total_fee column to bookings table and implements
--   automatic fee calculation via database trigger when
--   booking status changes to 'confirmed'.
--   Fee = pilgrims_count * price_per_pax (from subscription)
-- =====================================================

-- =====================================================
-- STAP 1: Kolom Toevoegen
-- =====================================================

ALTER TABLE public.bookings
ADD COLUMN IF NOT EXISTS total_fee NUMERIC(10, 2) NULL;

COMMENT ON COLUMN public.bookings.total_fee IS 
'Total fee for this booking calculated as pilgrims_count * price_per_pax from organization subscription. Automatically calculated when booking status changes to confirmed.';

-- =====================================================
-- STAP 2: De Trigger Functie
-- =====================================================

CREATE OR REPLACE FUNCTION public.trg_calculate_total_fee()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_price_per_pax NUMERIC(10, 2);
    v_custom_price_per_pax NUMERIC(10, 2);
    v_plan_price_per_pax NUMERIC(10, 2);
    v_total_fee NUMERIC(10, 2);
    v_subscription_found BOOLEAN := FALSE;
BEGIN
    -- Only calculate when status changes to 'confirmed'
    IF NEW.booking_status = 'confirmed' 
       AND (OLD.booking_status IS NULL OR OLD.booking_status != 'confirmed') THEN
        
        -- Validate required fields
        IF NEW.pilgrims_count IS NULL OR NEW.pilgrims_count <= 0 THEN
            RAISE WARNING 'Cannot calculate fee: pilgrims_count is NULL or <= 0 for booking %', NEW.id;
            NEW.total_fee := NULL;
            RETURN NEW;
        END IF;
        
        IF NEW.organisation_id IS NULL THEN
            RAISE WARNING 'Cannot calculate fee: organisation_id is NULL for booking %', NEW.id;
            NEW.total_fee := NULL;
            RETURN NEW;
        END IF;
        
        -- Get price_per_pax from organization subscription
        -- Priority: custom_price_per_pax > plan price_per_pax > 0
        SELECT 
            os.custom_price_per_pax,
            sp.price_per_pax,
            TRUE -- Mark that we found a subscription
        INTO 
            v_custom_price_per_pax,
            v_plan_price_per_pax,
            v_subscription_found
        FROM public.organization_subscriptions os
        INNER JOIN public.subscription_plans sp ON sp.id = os.plan_id
        WHERE os.organisatie_id = NEW.organisation_id
          AND os.status = 'actief'
          AND os.start_datum <= CURRENT_DATE
          AND os.eind_datum >= CURRENT_DATE
        ORDER BY os.start_datum DESC
        LIMIT 1;
        
        -- Determine final price_per_pax
        IF v_subscription_found THEN
            -- Use custom_price_per_pax if available, otherwise use plan default
            v_price_per_pax := COALESCE(v_custom_price_per_pax, v_plan_price_per_pax, 0);
        ELSE
            -- No active subscription found
            RAISE WARNING 'No active subscription found for organisation % (booking %). Setting fee to 0.', 
                NEW.organisation_id, NEW.id;
            v_price_per_pax := 0;
        END IF;
        
        -- Calculate total_fee
        v_total_fee := NEW.pilgrims_count * v_price_per_pax;
        
        -- Set total_fee on the booking
        NEW.total_fee := v_total_fee;
        
        -- Log calculation for debugging
        RAISE NOTICE 'Total fee calculated for booking %: % (pilgrims: %, price_per_pax: %, custom: %, plan: %)', 
            NEW.id, 
            v_total_fee, 
            NEW.pilgrims_count, 
            v_price_per_pax,
            v_custom_price_per_pax,
            v_plan_price_per_pax;
    END IF;
    
    -- If status is not 'confirmed' or was already 'confirmed', keep existing total_fee
    -- (Don't reset to NULL if status changes away from confirmed)
    IF NEW.booking_status != 'confirmed' AND OLD.booking_status = 'confirmed' THEN
        -- Status changed away from confirmed, but we keep the fee (historical record)
        -- Do nothing, keep existing total_fee
    END IF;
    
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.trg_calculate_total_fee() IS 
'Trigger function that automatically calculates total_fee when a booking status changes to confirmed.
Fee = pilgrims_count * price_per_pax (from organization subscription, custom or plan default).
Uses 0 if no active subscription is found.';

-- =====================================================
-- STAP 3: De Trigger
-- =====================================================

-- Drop trigger if exists (for idempotency)
DROP TRIGGER IF EXISTS trigger_calculate_booking_fee ON public.bookings;

-- Create trigger
CREATE TRIGGER trigger_calculate_booking_fee
BEFORE INSERT OR UPDATE ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.trg_calculate_total_fee();

COMMENT ON TRIGGER trigger_calculate_booking_fee ON public.bookings IS 
'Automatically calculates total_fee when booking status changes to confirmed.
Fires on INSERT (for cash payments) and UPDATE (for Stripe payments).';

-- =====================================================
-- STAP 4: Backfill (Data Reparatie)
-- =====================================================

-- Update existing confirmed bookings with NULL total_fee
-- Use a default price of 15.00 per pilgrim for historical data
UPDATE public.bookings
SET total_fee = pilgrims_count * 15.00
WHERE booking_status = 'confirmed'
  AND total_fee IS NULL
  AND pilgrims_count IS NOT NULL
  AND pilgrims_count > 0;

-- Log the number of updated records
DO $$
DECLARE
    v_updated_count INTEGER;
BEGIN
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    RAISE NOTICE 'Backfill completed: % confirmed bookings updated with default fee (15.00 per pilgrim)', v_updated_count;
END $$;

-- =====================================================
-- Migration Complete
-- =====================================================

