-- ============================================
-- Migration: Create booking_analytics_events table
-- Date: 2025-01-13
-- Purpose: Track booking funnel events and device types
-- ============================================

-- Create booking_analytics_events table
CREATE TABLE IF NOT EXISTS booking_analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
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
  )),
  device_type TEXT NOT NULL CHECK (device_type IN ('mobile', 'desktop', 'tablet')),
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_booking_analytics_events_trip_id ON booking_analytics_events(trip_id);
CREATE INDEX IF NOT EXISTS idx_booking_analytics_events_session_id ON booking_analytics_events(session_id);
CREATE INDEX IF NOT EXISTS idx_booking_analytics_events_event_type ON booking_analytics_events(event_type);
CREATE INDEX IF NOT EXISTS idx_booking_analytics_events_created_at ON booking_analytics_events(created_at);
CREATE INDEX IF NOT EXISTS idx_booking_analytics_events_trip_session ON booking_analytics_events(trip_id, session_id);

-- Enable Row Level Security
ALTER TABLE booking_analytics_events ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Allow anonymous inserts (for tracking)
CREATE POLICY "Allow anonymous inserts for booking analytics"
  ON booking_analytics_events
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- RLS Policy: Allow organisators to read their own trips' analytics
CREATE POLICY "Allow organisators to read their trips analytics"
  ON booking_analytics_events
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM trips t
      JOIN users u ON u.organisatie_id = t.organisatie_id
      WHERE t.id = booking_analytics_events.trip_id
        AND u.auth_user_id = auth.uid()
        AND u.role && ARRAY['organisator']::text[]
    )
  );

-- RLS Policy: Allow admins to read all analytics
CREATE POLICY "Allow admins to read all analytics"
  ON booking_analytics_events
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM users u
      WHERE u.auth_user_id = auth.uid()
        AND u.role && ARRAY['admin']::text[]
    )
  );
