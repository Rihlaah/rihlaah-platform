-- =====================================================
-- Fase 2.12.1 – Performance Indexes
-- =====================================================
-- Adds performance indexes for critical query paths in booking module
-- Focus on HIGH PRIORITY indexes that improve query performance significantly
--
-- Indexes are created with IF NOT EXISTS to allow safe re-runs
-- =====================================================

-- =====================================================
-- 1. bookings table indexes
-- =====================================================

-- Composite index for organizer bookings list (status filters + sorting)
-- Used in: organizer-bookings-list (future), booking queries with filters
CREATE INDEX IF NOT EXISTS idx_bookings_org_status_composite 
ON public.bookings(organisation_id, booking_status, payment_status, created_at DESC);

-- Composite index for trip + status filters
-- Used in: trip-specific booking queries
CREATE INDEX IF NOT EXISTS idx_bookings_trip_status_composite 
ON public.bookings(trip_id, booking_status, payment_status);

-- Index for created_at sorting (organizer bookings list)
-- Used in: organizer-bookings-list (future)
CREATE INDEX IF NOT EXISTS idx_bookings_created_at_desc 
ON public.bookings(created_at DESC);

-- =====================================================
-- 2. booking_pilgrims table indexes
-- =====================================================

-- Composite index for type lookups (main booker queries)
-- Used in: booking-checkout, webhook-stripe, booking-complete
CREATE INDEX IF NOT EXISTS idx_booking_pilgrims_booking_id_type 
ON public.booking_pilgrims(booking_id, type);

-- Partial index for open pilgrims (booking-complete flow)
-- Used in: booking-complete (finds pilgrims without pilgrim_id)
CREATE INDEX IF NOT EXISTS idx_booking_pilgrims_booking_id_null_pilgrim 
ON public.booking_pilgrims(booking_id) WHERE pilgrim_id IS NULL;

-- =====================================================
-- 3. booking_payments table indexes
-- =====================================================

-- Index for checkout session lookups
-- Used in: rpc_process_checkout_session_completed, webhook-stripe
CREATE INDEX IF NOT EXISTS idx_booking_payments_stripe_checkout_session_id 
ON public.booking_payments(stripe_checkout_session_id);

-- =====================================================
-- 4. organisaties table indexes
-- =====================================================

-- Composite index for slug + status lookup (primary path)
-- Used in: booking-public-config (primary lookup)
CREATE INDEX IF NOT EXISTS idx_organisaties_slug_status 
ON public.organisaties(slug, status) WHERE status = 'actief';

-- Index for bedrijfsnaam fallback (case-insensitive)
-- Used in: booking-public-config (fallback lookup)
CREATE INDEX IF NOT EXISTS idx_organisaties_bedrijfsnaam_status 
ON public.organisaties(lower(bedrijfsnaam), status) WHERE status = 'actief';

-- =====================================================
-- 5. trips table indexes
-- =====================================================

-- Composite index for slug + organisatie lookup (primary path)
-- Used in: booking-public-config (primary lookup)
CREATE INDEX IF NOT EXISTS idx_trips_slug_organisatie 
ON public.trips(slug, organisatie_id);

-- Composite index for reiscode + organisatie lookup (fallback)
-- Used in: booking-public-config (fallback lookup)
CREATE INDEX IF NOT EXISTS idx_trips_reiscode_organisatie 
ON public.trips(reiscode, organisatie_id);

-- =====================================================
-- 6. trip_accommodations table indexes
-- =====================================================

-- Index for trip_id lookups
-- Used in: booking-public-config, getBookableRoomTypes
CREATE INDEX IF NOT EXISTS idx_trip_accommodations_trip_id 
ON public.trip_accommodations(trip_id);

-- =====================================================
-- 7. room_type_counts table indexes
-- =====================================================

-- Composite index for accommodation + bookable filter
-- Used in: booking-public-config, getBookableRoomTypes
CREATE INDEX IF NOT EXISTS idx_room_type_counts_accommodation_bookable 
ON public.room_type_counts(accommodation_id, is_bookable) WHERE is_bookable = true;

-- Partial index for count > 0 checks (room availability)
-- Used in: room availability queries, booking-create validation
CREATE INDEX IF NOT EXISTS idx_room_type_counts_count_positive 
ON public.room_type_counts(count) WHERE count > 0;

-- =====================================================
-- 8. room_availability table indexes
-- =====================================================

-- Composite index for accommodation + available filter
-- Used in: booking-public-config (occupancy lookup)
CREATE INDEX IF NOT EXISTS idx_room_availability_accommodation_available 
ON public.room_availability(accommodation_id, is_available) WHERE is_available = true;

-- =====================================================
-- 9. pilgrims table indexes
-- =====================================================

-- Composite index for unique constraint check (ON CONFLICT)
-- Used in: rpc_complete_booking_with_pilgrims (ON CONFLICT check)
-- Note: This index supports the unique constraint on (organisatie_id, lower(email))
CREATE INDEX IF NOT EXISTS idx_pilgrims_organisatie_email 
ON public.pilgrims(organisatie_id, lower(email));

-- =====================================================
-- 10. trip_pilgrims table indexes
-- =====================================================

-- Composite index for unique constraint check (ON CONFLICT)
-- Used in: rpc_complete_booking_with_pilgrims (ON CONFLICT check)
-- Note: This index supports the unique constraint on (trip_id, pilgrim_id)
CREATE INDEX IF NOT EXISTS idx_trip_pilgrims_trip_pilgrim 
ON public.trip_pilgrims(trip_id, pilgrim_id);

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON INDEX idx_bookings_org_status_composite IS 
'Composite index for organizer bookings list queries with status filters and sorting';

COMMENT ON INDEX idx_booking_pilgrims_booking_id_type IS 
'Composite index for finding main booker or additional pilgrims by booking_id and type';

COMMENT ON INDEX idx_booking_pilgrims_booking_id_null_pilgrim IS 
'Partial index for finding open pilgrims (without pilgrim_id) in booking-complete flow';

COMMENT ON INDEX idx_organisaties_slug_status IS 
'Composite index for slug-based organisation lookup in booking-public-config';

COMMENT ON INDEX idx_trips_slug_organisatie IS 
'Composite index for slug-based trip lookup in booking-public-config';

COMMENT ON INDEX idx_room_type_counts_accommodation_bookable IS 
'Composite index for finding bookable room types by accommodation';

COMMENT ON INDEX idx_pilgrims_organisatie_email IS 
'Composite index supporting unique constraint check in rpc_complete_booking_with_pilgrims';

COMMENT ON INDEX idx_trip_pilgrims_trip_pilgrim IS 
'Composite index supporting unique constraint check in rpc_complete_booking_with_pilgrims';

