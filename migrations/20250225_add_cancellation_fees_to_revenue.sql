-- =====================================================
-- Fix RPC Function: rpc_get_organizer_stats
-- =====================================================
-- Update: Add cancellation fees (correction_amount from credit notes) to total revenue
-- =====================================================
-- 
-- The total revenue calculation now includes:
-- 1. Sum of confirmed bookings (total_amount)
-- 2. Sum of cancellation fees from credit notes (correction_amount)
-- 
-- This ensures that cancellation fees are counted as revenue,
-- as they represent income retained by the organization.
-- =====================================================

DROP FUNCTION IF EXISTS public.rpc_get_organizer_stats(UUID, TIMESTAMPTZ, TIMESTAMPTZ) CASCADE;

CREATE OR REPLACE FUNCTION public.rpc_get_organizer_stats(
    p_org_id UUID,
    p_start_date TIMESTAMPTZ,
    p_end_date TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_result JSONB;
    v_total_bookings INTEGER;
    v_total_pilgrims INTEGER;
    v_total_revenue NUMERIC;
    v_cancellation_fees NUMERIC;
    v_cancelled_bookings INTEGER;
    v_average_revenue NUMERIC;
    v_paid_count INTEGER;
    v_deposit_paid_count INTEGER;
    v_unpaid_count INTEGER;
    v_overdue_count INTEGER;
    v_total_active_trips INTEGER;
    v_timeline_data JSONB;
    v_top_trips JSONB;
    v_gender_counts JSONB;
    v_average_age NUMERIC;
    v_medical_count INTEGER;
    v_mobility_count INTEGER;
    v_total_pilgrims_for_demo INTEGER;
    v_date_diff_days INTEGER;
    v_use_weeks BOOLEAN;
    v_average_lead_time NUMERIC;
    v_average_pilgrims_per_booking NUMERIC;
BEGIN
    -- =====================================================
    -- 1. KPI's (Totalen)
    -- =====================================================
    
    -- Total bookings (confirmed only)
    SELECT COUNT(*)
    INTO v_total_bookings
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Total pilgrims
    SELECT COALESCE(SUM(pilgrims_count), 0)
    INTO v_total_pilgrims
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Total revenue from confirmed bookings
    SELECT COALESCE(SUM(total_amount), 0)
    INTO v_total_revenue
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Add cancellation fees from credit notes
    -- These are stored as positive amounts in correction_amount
    SELECT COALESCE(SUM(i.correction_amount), 0)
    INTO v_cancellation_fees
    FROM public.invoices i
    INNER JOIN public.bookings b ON b.id = i.booking_id
    WHERE b.organisation_id = p_org_id
      AND i.type = 'credit_note'
      AND i.correction_amount > 0
      AND i.created_at >= p_start_date
      AND i.created_at <= p_end_date;
    
    -- Add cancellation fees to total revenue
    v_total_revenue := v_total_revenue + v_cancellation_fees;
    
    -- Cancelled bookings
    SELECT COUNT(*)
    INTO v_cancelled_bookings
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'cancelled'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Average revenue
    IF v_total_bookings > 0 THEN
        v_average_revenue := v_total_revenue / v_total_bookings;
    ELSE
        v_average_revenue := 0;
    END IF;
    
    -- Average pilgrims per booking
    IF v_total_bookings > 0 THEN
        v_average_pilgrims_per_booking := v_total_pilgrims::NUMERIC / v_total_bookings;
    ELSE
        v_average_pilgrims_per_booking := 0;
    END IF;
    
    -- Average lead time (days between booking and trip start)
    SELECT COALESCE(AVG((t.startdatum::DATE - DATE(b.created_at))), 0)
    INTO v_average_lead_time
    FROM public.bookings b
    INNER JOIN public.trips t ON t.id = b.trip_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND t.startdatum IS NOT NULL;
    
    -- Round to 0 decimals
    v_average_lead_time := ROUND(v_average_lead_time, 0);
    
    -- Payment status counts
    SELECT 
        COUNT(*) FILTER (WHERE payment_status = 'paid'),
        COUNT(*) FILTER (WHERE payment_status = 'deposit_paid'),
        COUNT(*) FILTER (WHERE payment_status = 'unpaid' OR payment_status = 'awaiting_payment')
    INTO v_paid_count, v_deposit_paid_count, v_unpaid_count
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Overdue count (confirmed bookings, not paid, trip starts within 14 days)
    -- NOTE: This is NOT filtered by date range - it's a current health check
    SELECT COUNT(*)
    INTO v_overdue_count
    FROM public.bookings b
    INNER JOIN public.trips t ON t.id = b.trip_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.payment_status NOT IN ('paid', 'deposit_paid')
      AND t.startdatum < (CURRENT_DATE + INTERVAL '14 days')
      AND t.startdatum >= CURRENT_DATE;
    
    -- =====================================================
    -- 2. Timeline Data (Grouped by day or week)
    -- =====================================================
    
    -- FIX: Direct date subtraction returns integer (days), no need for EXTRACT
    v_date_diff_days := (p_end_date::DATE - p_start_date::DATE);
    v_use_weeks := v_date_diff_days > 90;
    
    IF v_use_weeks THEN
        -- Group by week
        WITH week_series AS (
            SELECT 
                DATE_TRUNC('week', generate_series(
                    DATE_TRUNC('week', p_start_date::DATE),
                    DATE_TRUNC('week', p_end_date::DATE) + INTERVAL '6 days',
                    INTERVAL '1 week'
                ))::DATE AS week_start
        ),
        booking_weekly AS (
            SELECT 
                DATE_TRUNC('week', DATE(b.created_at))::DATE AS week_start,
                COALESCE(SUM(b.total_amount), 0) AS revenue,
                COUNT(*) AS bookings,
                COALESCE(SUM(b.pilgrims_count), 0) AS pilgrims,
                COUNT(*) FILTER (WHERE b.booking_status = 'cancelled') AS cancellations
            FROM public.bookings b
            WHERE b.organisation_id = p_org_id
              AND b.created_at >= p_start_date
              AND b.created_at <= p_end_date
              AND b.booking_status = 'confirmed'
            GROUP BY DATE_TRUNC('week', DATE(b.created_at))
        ),
        cancellation_fees_weekly AS (
            SELECT 
                DATE_TRUNC('week', DATE(i.created_at))::DATE AS week_start,
                COALESCE(SUM(i.correction_amount), 0) AS cancellation_fees
            FROM public.invoices i
            INNER JOIN public.bookings b ON b.id = i.booking_id
            WHERE b.organisation_id = p_org_id
              AND i.type = 'credit_note'
              AND i.correction_amount > 0
              AND i.created_at >= p_start_date
              AND i.created_at <= p_end_date
            GROUP BY DATE_TRUNC('week', DATE(i.created_at))
        )
        SELECT jsonb_agg(
            jsonb_build_object(
                'date', ws.week_start::TEXT,
                'revenue', COALESCE(bw.revenue, 0) + COALESCE(cf.cancellation_fees, 0),
                'bookings', COALESCE(bw.bookings, 0),
                'pilgrims', COALESCE(bw.pilgrims, 0),
                'cancellations', COALESCE(bw.cancellations, 0)
            )
            ORDER BY ws.week_start
        )
        INTO v_timeline_data
        FROM week_series ws
        LEFT JOIN booking_weekly bw ON ws.week_start = bw.week_start
        LEFT JOIN cancellation_fees_weekly cf ON ws.week_start = cf.week_start;
    ELSE
        -- Group by day
        WITH date_series AS (
            SELECT generate_series(
                DATE(p_start_date),
                DATE(p_end_date),
                INTERVAL '1 day'
            )::DATE AS date
        ),
        booking_daily AS (
            SELECT 
                DATE(b.created_at) AS date,
                COALESCE(SUM(b.total_amount), 0) AS revenue,
                COUNT(*) AS bookings,
                COALESCE(SUM(b.pilgrims_count), 0) AS pilgrims,
                COUNT(*) FILTER (WHERE b.booking_status = 'cancelled') AS cancellations
            FROM public.bookings b
            WHERE b.organisation_id = p_org_id
              AND b.created_at >= p_start_date
              AND b.created_at <= p_end_date
              AND b.booking_status = 'confirmed'
            GROUP BY DATE(b.created_at)
        ),
        cancellation_fees_daily AS (
            SELECT 
                DATE(i.created_at) AS date,
                COALESCE(SUM(i.correction_amount), 0) AS cancellation_fees
            FROM public.invoices i
            INNER JOIN public.bookings b ON b.id = i.booking_id
            WHERE b.organisation_id = p_org_id
              AND i.type = 'credit_note'
              AND i.correction_amount > 0
              AND i.created_at >= p_start_date
              AND i.created_at <= p_end_date
            GROUP BY DATE(i.created_at)
        )
        SELECT jsonb_agg(
            jsonb_build_object(
                'date', ds.date::TEXT,
                'revenue', COALESCE(bd.revenue, 0) + COALESCE(cf.cancellation_fees, 0),
                'bookings', COALESCE(bd.bookings, 0),
                'pilgrims', COALESCE(bd.pilgrims, 0),
                'cancellations', COALESCE(bd.cancellations, 0)
            )
            ORDER BY ds.date
        )
        INTO v_timeline_data
        FROM date_series ds
        LEFT JOIN booking_daily bd ON ds.date = bd.date
        LEFT JOIN cancellation_fees_daily cf ON ds.date = cf.date;
    END IF;
    
    -- =====================================================
    -- 3. Reizen (Toplijst)
    -- =====================================================
    
    -- Total active trips
    SELECT COUNT(DISTINCT trip_id)
    INTO v_total_active_trips
    FROM public.bookings
    WHERE organisation_id = p_org_id
      AND booking_status = 'confirmed'
      AND created_at >= p_start_date
      AND created_at <= p_end_date;
    
    -- Top 3 trips (revenue includes cancellation fees from credit notes)
    WITH trip_stats AS (
        SELECT 
            t.id,
            t.reisnaam,
            COUNT(b.id) AS booking_count,
            COALESCE(SUM(b.total_amount), 0) AS booking_revenue,
            COALESCE(SUM(cf.cancellation_fees), 0) AS cancellation_fees
        FROM public.trips t
        INNER JOIN public.bookings b ON b.trip_id = t.id
        LEFT JOIN (
            SELECT 
                i.booking_id,
                SUM(i.correction_amount) AS cancellation_fees
            FROM public.invoices i
            WHERE i.type = 'credit_note'
              AND i.correction_amount > 0
              AND i.created_at >= p_start_date
              AND i.created_at <= p_end_date
            GROUP BY i.booking_id
        ) cf ON cf.booking_id = b.id
        WHERE b.organisation_id = p_org_id
          AND b.booking_status = 'confirmed'
          AND b.created_at >= p_start_date
          AND b.created_at <= p_end_date
        GROUP BY t.id, t.reisnaam
        ORDER BY booking_count DESC
        LIMIT 3
    )
    SELECT jsonb_agg(
        jsonb_build_object(
            'name', reisnaam,
            'booking_count', booking_count,
            'revenue', booking_revenue + cancellation_fees
        )
    )
    INTO v_top_trips
    FROM trip_stats;
    
    -- =====================================================
    -- 4. Pelgrims (Demografie)
    -- =====================================================
    
    -- Gender counts (from booking_pilgrims)
    SELECT jsonb_build_object(
        'man', COUNT(*) FILTER (WHERE LOWER(gender) = 'man' OR LOWER(gender) = 'm'),
        'vrouw', COUNT(*) FILTER (WHERE LOWER(gender) = 'vrouw' OR LOWER(gender) = 'v' OR LOWER(gender) = 'f')
    )
    INTO v_gender_counts
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND bp.gender IS NOT NULL;
    
    -- Total pilgrims for demographics
    SELECT COUNT(*)
    INTO v_total_pilgrims_for_demo
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date;
    
    -- Average age (from booking_pilgrims.birthdate)
    SELECT COALESCE(AVG(EXTRACT(YEAR FROM AGE(bp.birthdate))), 0)
    INTO v_average_age
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND bp.birthdate IS NOT NULL;
    
    -- Medical count (from pilgrims table via booking_pilgrims.pilgrim_id)
    SELECT COUNT(DISTINCT p.id)
    INTO v_medical_count
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    LEFT JOIN public.pilgrims p ON p.id = bp.pilgrim_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND p.medische_aandoeningen IS NOT NULL
      AND p.medische_aandoeningen != '';
    
    -- Mobility count (rolstoel = true)
    SELECT COUNT(DISTINCT p.id)
    INTO v_mobility_count
    FROM public.booking_pilgrims bp
    INNER JOIN public.bookings b ON b.id = bp.booking_id
    LEFT JOIN public.pilgrims p ON p.id = bp.pilgrim_id
    WHERE b.organisation_id = p_org_id
      AND b.booking_status = 'confirmed'
      AND b.created_at >= p_start_date
      AND b.created_at <= p_end_date
      AND p.rolstoel = true;
    
    -- =====================================================
    -- 5. Build Result JSON
    -- =====================================================
    
    v_result := jsonb_build_object(
        'kpis', jsonb_build_object(
            'total_bookings', v_total_bookings,
            'total_pilgrims', v_total_pilgrims,
            'total_revenue', v_total_revenue,
            'cancelled_bookings', v_cancelled_bookings,
            'average_revenue', v_average_revenue,
            'average_pilgrims_per_booking', ROUND(v_average_pilgrims_per_booking, 1),
            'average_lead_time', v_average_lead_time,
            'payment_status_counts', jsonb_build_object(
                'paid', v_paid_count,
                'deposit_paid', v_deposit_paid_count,
                'unpaid', v_unpaid_count
            ),
            'overdue_count', v_overdue_count
        ),
        'timeline', COALESCE(v_timeline_data, '[]'::jsonb),
        'trips', jsonb_build_object(
            'total_active_trips', v_total_active_trips,
            'top_trips', COALESCE(v_top_trips, '[]'::jsonb)
        ),
        'pilgrims', jsonb_build_object(
            'gender_counts', COALESCE(v_gender_counts, '{"man": 0, "vrouw": 0}'::jsonb),
            'average_age', ROUND(v_average_age, 1),
            'medical_count', v_medical_count,
            'mobility_count', v_mobility_count,
            'total_for_demo', v_total_pilgrims_for_demo
        )
    );
    
    RETURN v_result;
END;
$$;

-- Add comment
COMMENT ON FUNCTION public.rpc_get_organizer_stats IS 'Returns comprehensive statistics for an organizer including KPIs, timeline data, trips, and pilgrim demographics. Total revenue includes cancellation fees from credit notes.';

