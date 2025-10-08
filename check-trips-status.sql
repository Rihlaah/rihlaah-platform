-- Check all trips and their status values
SELECT 
    id,
    reisnaam,
    status,
    startdatum,
    einddatum,
    organisatie_id,
    created_at
FROM public.trips
ORDER BY created_at DESC;

-- Count trips by status
SELECT 
    status,
    COUNT(*) as count
FROM public.trips
GROUP BY status
ORDER BY status;

-- Check for trips that should be counted as active
SELECT 
    'Should be active' as category,
    COUNT(*) as count
FROM public.trips
WHERE status IN ('gepland', 'op_reis');
