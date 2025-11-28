-- =====================================================
-- Migration: Backfill slug columns
-- Date: 2025-02
-- Description: Populates slug columns for existing records
-- =====================================================

-- =====================================================
-- 1. Backfill organisaties slugs
-- =====================================================

-- Count records that need backfilling
DO $$
DECLARE
  org_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO org_count
  FROM public.organisaties
  WHERE slug IS NULL OR slug = '';
  
  RAISE NOTICE 'Backfilling slugs for % organisaties', org_count;
END $$;

-- Update organisaties with generated slugs
UPDATE public.organisaties
SET slug = public.generate_slug(bedrijfsnaam)
WHERE slug IS NULL OR slug = '';

-- Report results
DO $$
DECLARE
  updated_count INTEGER;
BEGIN
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RAISE NOTICE 'Updated % organisatie slugs', updated_count;
END $$;

-- =====================================================
-- 2. Backfill trips slugs
-- =====================================================

-- Count records that need backfilling
DO $$
DECLARE
  trip_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO trip_count
  FROM public.trips
  WHERE slug IS NULL OR slug = '';
  
  RAISE NOTICE 'Backfilling slugs for % trips', trip_count;
END $$;

-- Update trips with generated slugs
UPDATE public.trips
SET slug = public.generate_slug(reisnaam)
WHERE slug IS NULL OR slug = '';

-- Report results
DO $$
DECLARE
  updated_count INTEGER;
BEGIN
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RAISE NOTICE 'Updated % trip slugs', updated_count;
END $$;

-- =====================================================
-- Notes:
-- - This script should be run after triggers are created
-- - All existing records will get slugs generated
-- - Manual review recommended for duplicate slug handling
-- =====================================================

