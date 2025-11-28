-- =====================================================
-- Migration: Slug validation queries
-- Date: 2025-02
-- Description: Validation queries to check slug population
-- =====================================================

-- =====================================================
-- 1. Count organisaties without slugs
-- =====================================================

SELECT 
  'Organisaties zonder slug' AS check_type,
  COUNT(*) AS count
FROM public.organisaties
WHERE slug IS NULL OR slug = '';

-- =====================================================
-- 2. Count trips without slugs
-- =====================================================

SELECT 
  'Trips zonder slug' AS check_type,
  COUNT(*) AS count
FROM public.trips
WHERE slug IS NULL OR slug = '';

-- =====================================================
-- 3. Check for duplicate slugs in organisaties
-- =====================================================

SELECT 
  'Duplicate organisatie slugs' AS check_type,
  slug,
  COUNT(*) AS duplicate_count
FROM public.organisaties
WHERE slug IS NOT NULL AND slug != ''
GROUP BY slug
HAVING COUNT(*) > 1
ORDER BY duplicate_count DESC;

-- =====================================================
-- 4. Check for duplicate slugs in trips
-- =====================================================

SELECT 
  'Duplicate trip slugs' AS check_type,
  slug,
  COUNT(*) AS duplicate_count
FROM public.trips
WHERE slug IS NOT NULL AND slug != ''
GROUP BY slug
HAVING COUNT(*) > 1
ORDER BY duplicate_count DESC;

-- =====================================================
-- 5. Sample slugs from organisaties (10 examples)
-- =====================================================

SELECT 
  'Organisatie slug examples' AS check_type,
  id,
  bedrijfsnaam,
  slug
FROM public.organisaties
WHERE slug IS NOT NULL AND slug != ''
ORDER BY created_at DESC
LIMIT 10;

-- =====================================================
-- 6. Sample slugs from trips (10 examples)
-- =====================================================

SELECT 
  'Trip slug examples' AS check_type,
  id,
  reisnaam,
  slug
FROM public.trips
WHERE slug IS NOT NULL AND slug != ''
ORDER BY created_at DESC
LIMIT 10;

-- =====================================================
-- 7. Summary statistics
-- =====================================================

SELECT 
  'Summary' AS check_type,
  (SELECT COUNT(*) FROM public.organisaties WHERE slug IS NOT NULL AND slug != '') AS organisaties_with_slug,
  (SELECT COUNT(*) FROM public.organisaties WHERE slug IS NULL OR slug = '') AS organisaties_without_slug,
  (SELECT COUNT(*) FROM public.trips WHERE slug IS NOT NULL AND slug != '') AS trips_with_slug,
  (SELECT COUNT(*) FROM public.trips WHERE slug IS NULL OR slug = '') AS trips_without_slug,
  (SELECT COUNT(DISTINCT slug) FROM public.organisaties WHERE slug IS NOT NULL AND slug != '') AS unique_org_slugs,
  (SELECT COUNT(DISTINCT slug) FROM public.trips WHERE slug IS NOT NULL AND slug != '') AS unique_trip_slugs;

-- =====================================================
-- Notes:
-- - Run these queries after backfill to validate results
-- - Duplicate slugs need manual resolution
-- - All records should have slugs after backfill
-- =====================================================

