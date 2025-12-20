-- =====================================================
-- RPC Function: rpc_get_admin_stats
-- =====================================================
-- Returns core statistics for admin dashboard (platform-wide)
-- Parameters: p_start_date, p_end_date
-- Returns: JSON object with revenue, bookings, and pilgrims totals
-- 
-- Note: This function uses the same SQL logic as rpc_get_organizer_stats
-- but without organisation_id filter (global scope for admin)
-- 
-- Update: Total revenue now includes cancellation fees from credit notes
-- (correction_amount), consistent with organizer dashboard logic.
-- =====================================================

DROP FUNCTION IF EXISTS public.rpc_get_admin_stats(TIMESTAMPTZ, TIMESTAMPTZ) CASCADE;

CREATE OR REPLACE FUNCTION public.rpc_get_admin_stats(
    p_start_date TIMESTAMPTZ,
    p_end_date TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_total_revenue NUMERIC;
    v_cancellation_fees NUMERIC;
    v_rooms_revenue NUMERIC;
    v_extras_revenue NUMERIC;
    v_total_bookings INTEGER;
    v_new_pilgrims INTEGER;
BEGIN
    -- Total revenue from confirmed bookings (SUM of total_amount)
    SELECT COALESCE(SUM(total_amount), 0)
    INTO v_total_revenue
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Add cancellation fees from credit notes
    -- These are stored as positive amounts in correction_amount
    -- Global scope: no organisation_id filter, but exclude orphan bookings
    SELECT COALESCE(SUM(i.correction_amount), 0)
    INTO v_cancellation_fees
    FROM public.invoices i
    INNER JOIN public.bookings b ON b.id = i.booking_id
    WHERE i.type = 'credit_note'
      AND i.correction_amount > 0
      AND i.created_at >= p_start_date
      AND i.created_at <= p_end_date
      AND b.organisation_id IS NOT NULL; -- Global admin filter (exclude orphans)
    
    -- Add cancellation fees to total revenue
    v_total_revenue := v_total_revenue + v_cancellation_fees;
    
    -- Rooms revenue (SUM of rooms_amount)
    SELECT COALESCE(SUM(rooms_amount), 0)
    INTO v_rooms_revenue
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Extras revenue (SUM of extras_amount)
    SELECT COALESCE(SUM(extras_amount), 0)
    INTO v_extras_revenue
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Total bookings (COUNT)
    SELECT COUNT(*)
    INTO v_total_bookings
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- New pilgrims (SUM of pilgrims_count)
    SELECT COALESCE(SUM(pilgrims_count), 0)
    INTO v_new_pilgrims
    FROM public.bookings
    WHERE booking_status = 'confirmed'
      AND organisation_id IS NOT NULL
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Return JSON object
    RETURN jsonb_build_object(
        'total_revenue', v_total_revenue,
        'rooms_revenue', v_rooms_revenue,
        'extras_revenue', v_extras_revenue,
        'total_bookings', v_total_bookings,
        'new_pilgrims', v_new_pilgrims
    );
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_get_admin_stats IS 
'Returns core statistics for admin dashboard (platform-wide). Uses same SQL logic as rpc_get_organizer_stats but without organisation_id filter. Filters on booking_status = confirmed and excludes orphan bookings. Total revenue includes cancellation fees from credit notes (correction_amount).';

