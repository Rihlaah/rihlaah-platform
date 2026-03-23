-- Automatic Trip Status Update
-- This script creates a function and trigger to automatically update trip status
-- based on startdatum and einddatum

-- Step 1: Create function to calculate trip status
CREATE OR REPLACE FUNCTION calculate_trip_status(
  start_date DATE,
  end_date DATE
)
RETURNS TEXT AS $$
DECLARE
  today_date DATE;
  start_date_only DATE;
  end_date_only DATE;
BEGIN
  -- Get today's date (without time)
  today_date := CURRENT_DATE;
  
  -- Ensure dates are DATE type (strip time if any)
  start_date_only := start_date;
  end_date_only := end_date;
  
  -- Calculate status based on dates
  IF start_date_only > today_date THEN
    RETURN 'gepland';
  ELSIF end_date_only >= today_date THEN
    RETURN 'op_reis';
  ELSE
    RETURN 'gearchiveerd';
  END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Step 2: Create trigger function to automatically update status
CREATE OR REPLACE FUNCTION update_trip_status()
RETURNS TRIGGER AS $$
BEGIN
  -- Automatically calculate and set status based on dates
  NEW.status := calculate_trip_status(NEW.startdatum, NEW.einddatum);
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 3: Create trigger for INSERT operations
DROP TRIGGER IF EXISTS update_trip_status_on_insert ON public.trips;
CREATE TRIGGER update_trip_status_on_insert
  BEFORE INSERT ON public.trips
  FOR EACH ROW
  EXECUTE FUNCTION update_trip_status();

-- Step 4: Create trigger for UPDATE operations (when startdatum or einddatum changes)
DROP TRIGGER IF EXISTS update_trip_status_on_update ON public.trips;
CREATE TRIGGER update_trip_status_on_update
  BEFORE UPDATE ON public.trips
  FOR EACH ROW
  WHEN (
    OLD.startdatum IS DISTINCT FROM NEW.startdatum OR
    OLD.einddatum IS DISTINCT FROM NEW.einddatum
  )
  EXECUTE FUNCTION update_trip_status();

-- Step 5: Update all existing trips to have correct status
UPDATE public.trips
SET status = calculate_trip_status(startdatum, einddatum);

-- Step 6: Verify the update
SELECT 
  id,
  reisnaam,
  startdatum,
  einddatum,
  status,
  calculate_trip_status(startdatum, einddatum) as calculated_status
FROM public.trips
ORDER BY startdatum DESC
LIMIT 10;

