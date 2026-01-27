-- ============================================
-- Bulk Upsert Room Type Counts RPC Function
-- ============================================
-- This function performs bulk upsert operations for room_type_counts
-- to avoid N+1 query problems and prevent timeouts
--
-- Parameters:
--   _param_accommodation_id: UUID of the accommodation
--   _param_counts: JSONB array of objects with room_type, count, and remarks
--
-- Logic:
--   1. Delete existing counts for this accommodation that are NOT in the new list
--   2. Insert or update all items in the array using ON CONFLICT
--   3. Preserve existing fields (price_per_person, is_bookable, descriptions) on update
-- ============================================

CREATE OR REPLACE FUNCTION bulk_upsert_room_type_counts(
  _param_accommodation_id UUID,
  _param_counts JSONB
)
RETURNS TABLE (
  id UUID,
  accommodation_id UUID,
  room_type VARCHAR,
  count INTEGER,
  remarks TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
) AS $$
DECLARE
  count_item JSONB;
  room_types_to_keep TEXT[] := ARRAY[]::TEXT[];
BEGIN
  -- Step 1: Extract room_type values from the input array to build a list of types to keep
  FOR count_item IN SELECT * FROM jsonb_array_elements(_param_counts)
  LOOP
    room_types_to_keep := array_append(room_types_to_keep, count_item->>'room_type');
  END LOOP;

  -- Step 2: Delete existing counts that are NOT in the new list
  -- Only delete if there are items in the new list (to avoid deleting everything if _param_counts is empty)
  IF array_length(room_types_to_keep, 1) > 0 THEN
    DELETE FROM room_type_counts
    WHERE accommodation_id = _param_accommodation_id
      AND room_type != ALL(room_types_to_keep);
  ELSE
    -- If _param_counts is empty, delete all counts for this accommodation
    DELETE FROM room_type_counts
    WHERE accommodation_id = _param_accommodation_id;
  END IF;

  -- Step 3: Insert or update all items using ON CONFLICT
  -- Use a CTE to transform JSONB array into rows, then upsert
  WITH input_data AS (
    SELECT
      (item->>'room_type')::VARCHAR AS room_type,
      (item->>'count')::INTEGER AS count,
      NULLIF(item->>'remarks', '')::TEXT AS remarks
    FROM jsonb_array_elements(_param_counts) AS item
  )
  INSERT INTO room_type_counts (
    accommodation_id,
    room_type,
    count,
    remarks,
    updated_at
  )
  SELECT
    _param_accommodation_id,
    input_data.room_type,
    input_data.count,
    input_data.remarks,
    NOW()
  FROM input_data
  ON CONFLICT (accommodation_id, room_type)
  DO UPDATE SET
    count = EXCLUDED.count,
    remarks = EXCLUDED.remarks,
    updated_at = NOW()
    -- Preserve existing fields: price_per_person, is_bookable, description_1/2/3
    -- These are NOT updated to prevent accidental overwrites

  -- Step 4: Return the updated records
  RETURN QUERY
  SELECT
    rtc.id,
    rtc.accommodation_id,
    rtc.room_type,
    rtc.count,
    rtc.remarks,
    rtc.created_at,
    rtc.updated_at
  FROM room_type_counts rtc
  WHERE rtc.accommodation_id = _param_accommodation_id
  ORDER BY rtc.room_type;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- Grant execute permission
-- ============================================
GRANT EXECUTE ON FUNCTION bulk_upsert_room_type_counts(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION bulk_upsert_room_type_counts(UUID, JSONB) TO service_role;

-- ============================================
-- Comments
-- ============================================
COMMENT ON FUNCTION bulk_upsert_room_type_counts(UUID, JSONB) IS 
'Bulk upsert room type counts for an accommodation. Deletes existing counts not in the new list, then inserts/updates all items. Preserves price_per_person, is_bookable, and description fields on update.';
