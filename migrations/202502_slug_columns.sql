-- =====================================================
-- Migration: Add slug columns to organisaties and trips
-- Date: 2025-02
-- Description: Adds slug columns for URL-friendly identifiers
-- =====================================================

-- =====================================================
-- 1. Add slug column to organisaties
-- =====================================================

ALTER TABLE public.organisaties
ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE;

-- Add comment
COMMENT ON COLUMN public.organisaties.slug IS 'URL-friendly identifier for organisation, auto-generated from bedrijfsnaam';

-- =====================================================
-- 2. Add slug column to trips
-- =====================================================

ALTER TABLE public.trips
ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE;

-- Add comment
COMMENT ON COLUMN public.trips.slug IS 'URL-friendly identifier for trip, auto-generated from reisnaam';

-- =====================================================
-- Notes:
-- - Columns are nullable initially (no NOT NULL constraint)
-- - UNIQUE constraint is added to prevent duplicates
-- - After backfill, NOT NULL constraint can be added in a future migration
-- =====================================================

