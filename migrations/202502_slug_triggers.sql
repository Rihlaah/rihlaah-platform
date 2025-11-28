-- =====================================================
-- Migration: Slug generation triggers
-- Date: 2025-02
-- Description: Creates function and triggers for automatic slug generation
-- =====================================================

-- =====================================================
-- 1. Create slug generation function
-- =====================================================

CREATE OR REPLACE FUNCTION public.generate_slug(input_text TEXT)
RETURNS TEXT AS $$
DECLARE
  slug_text TEXT;
BEGIN
  -- Convert to lowercase
  slug_text := LOWER(input_text);
  
  -- Replace non-alphanumeric characters with hyphens
  slug_text := REGEXP_REPLACE(slug_text, '[^a-z0-9]+', '-', 'g');
  
  -- Replace multiple consecutive hyphens with single hyphen
  slug_text := REGEXP_REPLACE(slug_text, '-+', '-', 'g');
  
  -- Trim hyphens from start and end
  slug_text := TRIM(BOTH '-' FROM slug_text);
  
  RETURN slug_text;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Add comment
COMMENT ON FUNCTION public.generate_slug(TEXT) IS 'Generates URL-friendly slug from input text';

-- =====================================================
-- 2. Trigger function for organisaties
-- =====================================================

CREATE OR REPLACE FUNCTION public.set_organisatie_slug()
RETURNS TRIGGER AS $$
BEGIN
  -- Generate slug if it's NULL or empty
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    NEW.slug := public.generate_slug(NEW.bedrijfsnaam);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add comment
COMMENT ON FUNCTION public.set_organisatie_slug() IS 'Trigger function to auto-generate slug for organisaties from bedrijfsnaam';

-- =====================================================
-- 3. Trigger for organisaties
-- =====================================================

-- Drop trigger if it exists
DROP TRIGGER IF EXISTS trigger_set_organisatie_slug ON public.organisaties;

-- Create trigger
CREATE TRIGGER trigger_set_organisatie_slug
  BEFORE INSERT OR UPDATE OF bedrijfsnaam ON public.organisaties
  FOR EACH ROW
  EXECUTE FUNCTION public.set_organisatie_slug();

-- =====================================================
-- 4. Trigger function for trips
-- =====================================================

CREATE OR REPLACE FUNCTION public.set_trip_slug()
RETURNS TRIGGER AS $$
BEGIN
  -- Generate slug if it's NULL or empty
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    NEW.slug := public.generate_slug(NEW.reisnaam);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add comment
COMMENT ON FUNCTION public.set_trip_slug() IS 'Trigger function to auto-generate slug for trips from reisnaam';

-- =====================================================
-- 5. Trigger for trips
-- =====================================================

-- Drop trigger if it exists
DROP TRIGGER IF EXISTS trigger_set_trip_slug ON public.trips;

-- Create trigger
CREATE TRIGGER trigger_set_trip_slug
  BEFORE INSERT OR UPDATE OF reisnaam ON public.trips
  FOR EACH ROW
  EXECUTE FUNCTION public.set_trip_slug();

-- =====================================================
-- Notes:
-- - Triggers fire on INSERT and UPDATE of name fields
-- - Slugs are only generated if slug is NULL or empty
-- - Manual slugs can be set by providing a value
-- =====================================================

