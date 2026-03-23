-- ============================================
-- Add Trip-Specific Settings
-- ============================================
-- This script adds trip-specific configuration settings
-- that override the default organization settings

-- ============================================
-- 1. Add trip-specific settings columns to trips table
-- ============================================

ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS max_groepsgrootte INTEGER;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS reis_publiceren_op_site BOOLEAN DEFAULT true;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS pushbericht_reisschema_wijziging BOOLEAN DEFAULT true;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS toon_reisschema_dagen_voor_vertrek INTEGER DEFAULT 7;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS stuur_survey_dagen_na_reis INTEGER DEFAULT 1;

-- ============================================
-- 2. Add comments for documentation
-- ============================================

COMMENT ON COLUMN public.trips.max_groepsgrootte IS 'Trip-specific maximum group size (overrides organization default)';
COMMENT ON COLUMN public.trips.reis_publiceren_op_site IS 'Whether to publish this trip on the public website';
COMMENT ON COLUMN public.trips.pushbericht_reisschema_wijziging IS 'Send push notifications for itinerary changes';
COMMENT ON COLUMN public.trips.toon_reisschema_dagen_voor_vertrek IS 'Show itinerary X days before departure';
COMMENT ON COLUMN public.trips.stuur_survey_dagen_na_reis IS 'Send survey X days after trip completion';

-- ============================================
-- 3. Update existing trips with default values
-- ============================================

-- Set default values for existing trips based on organization settings
UPDATE public.trips 
SET 
  max_groepsgrootte = COALESCE(
    (SELECT ts.max_groepsgrootte 
     FROM public.trip_settings ts 
     WHERE ts.organisatie_id = trips.organisatie_id), 
    15
  ),
  reis_publiceren_op_site = COALESCE(reis_publiceren_op_site, true),
  pushbericht_reisschema_wijziging = COALESCE(
    (SELECT ts.pushbericht_reisschema_wijziging 
     FROM public.trip_settings ts 
     WHERE ts.organisatie_id = trips.organisatie_id), 
    true
  ),
  toon_reisschema_dagen_voor_vertrek = COALESCE(
    (SELECT ts.toon_reisschema_dagen_voor_vertrek 
     FROM public.trip_settings ts 
     WHERE ts.organisatie_id = trips.organisatie_id), 
    7
  ),
  stuur_survey_dagen_na_reis = COALESCE(
    (SELECT ts.stuur_survey_dagen_na_reis 
     FROM public.trip_settings ts 
     WHERE ts.organisatie_id = trips.organisatie_id), 
    1
  )
WHERE max_groepsgrootte IS NULL;

-- ============================================
-- 4. Add indexes for performance
-- ============================================

CREATE INDEX IF NOT EXISTS idx_trips_publiceren_op_site ON public.trips(reis_publiceren_op_site);
CREATE INDEX IF NOT EXISTS idx_trips_max_groepsgrootte ON public.trips(max_groepsgrootte);

-- ============================================
-- 5. Update RLS policies (if needed)
-- ============================================

-- The existing RLS policies should already cover these new columns
-- since they're part of the trips table
