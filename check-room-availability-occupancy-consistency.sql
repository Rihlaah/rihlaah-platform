-- ============================================
-- Check: Room Availability Occupancy Consistency
-- ============================================
-- Doel: Controleer of er room_availability entries zijn waarbij
--       hetzelfde room_type verschillende max_occupancy waarden heeft
-- 
-- Dit is een data quality check om inconsistenties te vinden die
-- problemen kunnen veroorzaken in de booking flow en room assignment logica.
--
-- ============================================

-- Query 1: Vind alle room_types met meerdere max_occupancy waarden
SELECT 
    'INCONSISTENT_ROOM_TYPES' AS check_type,
    room_type,
    COUNT(DISTINCT max_occupancy) AS distinct_occupancy_count,
    STRING_AGG(DISTINCT max_occupancy::text, ', ' ORDER BY max_occupancy::text) AS occupancy_values,
    COUNT(*) AS total_rooms,
    MIN(max_occupancy) AS min_occupancy,
    MAX(max_occupancy) AS max_occupancy
FROM public.room_availability
WHERE room_type IS NOT NULL
GROUP BY room_type
HAVING COUNT(DISTINCT max_occupancy) > 1
ORDER BY room_type;

-- Query 2: Gedetailleerd overzicht van inconsistenties per accommodation
SELECT 
    'DETAILED_INCONSISTENCIES' AS check_type,
    ta.id AS accommodation_id,
    ta.hotel_name,
    ra.room_type,
    ra.max_occupancy,
    COUNT(*) AS rooms_with_this_occupancy,
    STRING_AGG(ra.room_number, ', ' ORDER BY ra.room_number) AS room_numbers
FROM public.room_availability ra
JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
WHERE ra.room_type IN (
    -- Alleen room_types die inconsistenties hebben
    SELECT room_type
    FROM public.room_availability
    WHERE room_type IS NOT NULL
    GROUP BY room_type
    HAVING COUNT(DISTINCT max_occupancy) > 1
)
GROUP BY ta.id, ta.hotel_name, ra.room_type, ra.max_occupancy
ORDER BY ta.hotel_name, ra.room_type, ra.max_occupancy;

-- Query 3: Samenvatting per accommodation
SELECT 
    'ACCOMMODATION_SUMMARY' AS check_type,
    ta.id AS accommodation_id,
    ta.hotel_name,
    COUNT(DISTINCT ra.room_type) AS distinct_room_types,
    COUNT(*) AS total_rooms,
    COUNT(CASE WHEN ra.room_type IN (
        SELECT room_type
        FROM public.room_availability
        WHERE room_type IS NOT NULL
        GROUP BY room_type
        HAVING COUNT(DISTINCT max_occupancy) > 1
    ) THEN 1 END) AS rooms_with_inconsistent_types
FROM public.room_availability ra
JOIN public.trip_accommodations ta ON ra.accommodation_id = ta.id
GROUP BY ta.id, ta.hotel_name
HAVING COUNT(CASE WHEN ra.room_type IN (
    SELECT room_type
    FROM public.room_availability
    WHERE room_type IS NOT NULL
    GROUP BY room_type
    HAVING COUNT(DISTINCT max_occupancy) > 1
) THEN 1 END) > 0
ORDER BY rooms_with_inconsistent_types DESC, ta.hotel_name;

-- Query 4: Overzicht van alle room_types en hun occupancy waarden (voor context)
SELECT 
    'ALL_ROOM_TYPES_OVERVIEW' AS check_type,
    room_type,
    COUNT(DISTINCT max_occupancy) AS distinct_occupancy_count,
    CASE 
        WHEN COUNT(DISTINCT max_occupancy) > 1 THEN '❌ INCONSISTENT'
        ELSE '✅ CONSISTENT'
    END AS consistency_status,
    STRING_AGG(DISTINCT max_occupancy::text, ', ' ORDER BY max_occupancy::text) AS occupancy_values,
    COUNT(*) AS total_rooms,
    MIN(max_occupancy) AS min_occupancy,
    MAX(max_occupancy) AS max_occupancy
FROM public.room_availability
WHERE room_type IS NOT NULL
GROUP BY room_type
ORDER BY 
    CASE WHEN COUNT(DISTINCT max_occupancy) > 1 THEN 0 ELSE 1 END, -- Inconsistent eerst
    room_type;

-- Query 5: Statistieken
SELECT 
    'STATISTICS' AS check_type,
    COUNT(DISTINCT room_type) AS total_distinct_room_types,
    COUNT(DISTINCT CASE WHEN room_type IN (
        SELECT room_type
        FROM public.room_availability
        WHERE room_type IS NOT NULL
        GROUP BY room_type
        HAVING COUNT(DISTINCT max_occupancy) > 1
    ) THEN room_type END) AS inconsistent_room_types_count,
    COUNT(*) AS total_rooms,
    COUNT(CASE WHEN room_type IN (
        SELECT room_type
        FROM public.room_availability
        WHERE room_type IS NOT NULL
        GROUP BY room_type
        HAVING COUNT(DISTINCT max_occupancy) > 1
    ) THEN 1 END) AS rooms_with_inconsistent_types,
    CASE 
        WHEN COUNT(DISTINCT CASE WHEN room_type IN (
            SELECT room_type
            FROM public.room_availability
            WHERE room_type IS NOT NULL
            GROUP BY room_type
            HAVING COUNT(DISTINCT max_occupancy) > 1
        ) THEN room_type END) = 0 THEN '✅ GEEN INCONSISTENTIES GEVONDEN'
        ELSE '❌ INCONSISTENTIES GEVONDEN - ZIE BOVENSTAANDE QUERIES'
    END AS overall_status
FROM public.room_availability
WHERE room_type IS NOT NULL;

