-- ============================================
-- Migration: Update booking_analytics_events CHECK constraint
-- Date: 2025-01-13
-- Purpose: Add new granular funnel tracking event types
-- ============================================

-- Drop the old CHECK constraint
ALTER TABLE booking_analytics_events
DROP CONSTRAINT IF EXISTS booking_analytics_events_event_type_check;

-- Add the new CHECK constraint with all event types
ALTER TABLE booking_analytics_events
ADD CONSTRAINT booking_analytics_events_event_type_check
CHECK (event_type IN (
  'view_page', 
  'interaction_start', 
  'interaction_persons',
  'interaction_rooms',
  'interaction_extras',
  'interaction_payment_schedule',
  'step_1_completed',
  'interaction_details_form',
  'interaction_payment_method',
  'step2_details', 
  'purchase_completed', 
  'drop_off'
));
