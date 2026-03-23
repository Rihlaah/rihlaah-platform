-- =====================================================
-- Data Integriteit Check: Bookings Amounts
-- =====================================================
-- Controleert of er boekingen zijn waarbij:
-- 1. total_amount !== (rooms_amount + extras_amount)
-- 2. NULL waarden in amount velden
-- 3. Negatieve waarden
-- =====================================================

-- Check 1: Bookings waar total_amount niet overeenkomt met rooms_amount + extras_amount
SELECT 
    id,
    booking_number,
    organisation_id,
    total_amount,
    rooms_amount,
    extras_amount,
    (COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0)) AS calculated_total,
    (total_amount - (COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0))) AS difference,
    booking_status,
    created_at
FROM public.bookings
WHERE booking_status = 'confirmed'
  AND organisation_id IS NOT NULL
  AND ABS(total_amount - (COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0))) > 0.01  -- Tolerantie voor floating point
ORDER BY ABS(total_amount - (COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0))) DESC;

-- Check 2: Aantal boekingen met verschil
SELECT 
    COUNT(*) AS bookings_with_difference,
    SUM(ABS(total_amount - (COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0)))) AS total_difference
FROM public.bookings
WHERE booking_status = 'confirmed'
  AND organisation_id IS NOT NULL
  AND ABS(total_amount - (COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0))) > 0.01;

-- Check 3: Vergelijk SUM(total_amount) vs SUM(rooms_amount + extras_amount) per organisatie
SELECT 
    organisation_id,
    COUNT(*) AS booking_count,
    SUM(total_amount) AS sum_total_amount,
    SUM(COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0)) AS sum_calculated_total,
    SUM(total_amount) - SUM(COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0)) AS difference,
    ABS(SUM(total_amount) - SUM(COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0))) AS abs_difference
FROM public.bookings
WHERE booking_status = 'confirmed'
  AND organisation_id IS NOT NULL
GROUP BY organisation_id
HAVING ABS(SUM(total_amount) - SUM(COALESCE(rooms_amount, 0) + COALESCE(extras_amount, 0))) > 0.01
ORDER BY abs_difference DESC;

-- Check 4: NULL waarden check
SELECT 
    COUNT(*) FILTER (WHERE total_amount IS NULL) AS null_total_amount,
    COUNT(*) FILTER (WHERE rooms_amount IS NULL) AS null_rooms_amount,
    COUNT(*) FILTER (WHERE extras_amount IS NULL) AS null_extras_amount
FROM public.bookings
WHERE booking_status = 'confirmed'
  AND organisation_id IS NOT NULL;

-- Check 5: Negatieve waarden check
SELECT 
    COUNT(*) FILTER (WHERE total_amount < 0) AS negative_total_amount,
    COUNT(*) FILTER (WHERE rooms_amount < 0) AS negative_rooms_amount,
    COUNT(*) FILTER (WHERE extras_amount < 0) AS negative_extras_amount
FROM public.bookings
WHERE booking_status = 'confirmed'
  AND organisation_id IS NOT NULL;

