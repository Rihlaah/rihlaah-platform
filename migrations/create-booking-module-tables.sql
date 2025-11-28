-- =====================================================
-- Rihlaah Booking Module - SQL Migrations
-- Fase 1.1: Database Schema Creation
-- =====================================================
-- 
-- This migration creates all new tables and modifies
-- existing tables for the booking module.
-- 
-- IMPORTANT:
-- - All new tables and columns are in English
-- - Existing table/column names remain unchanged
-- - No RLS, APIs, or functions in this migration
-- =====================================================

-- =====================================================
-- 1. CREATE NEW TABLES
-- =====================================================

-- 1.1 organization_booking_settings
-- Default booking settings at organization level
CREATE TABLE IF NOT EXISTS organization_booking_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisatie_id UUID NOT NULL UNIQUE REFERENCES organisaties(id) ON DELETE CASCADE,
    branding_logo_url TEXT,
    branding_header_image_url TEXT,
    branding_primary_color TEXT,
    branding_secondary_color TEXT,
    branding_background_color TEXT,
    branding_header_background_color TEXT,
    branding_button_color TEXT,
    welcome_text TEXT,
    persons_config JSONB,
    roomtypes_config JSONB,
    extras_config JSONB,
    deposit_enabled_default BOOLEAN DEFAULT false,
    deposit_percentage_default INTEGER,
    payment_methods_default JSONB,
    modal_config JSONB,
    longinfo_default TEXT,
    faq_default JSONB,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 1.2 trip_booking_settings
-- Per-trip overrides of organization defaults
-- Note: No branding overrides per trip
CREATE TABLE IF NOT EXISTS trip_booking_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL UNIQUE REFERENCES trips(id) ON DELETE CASCADE,
    use_organisation_branding BOOLEAN DEFAULT true,
    persons_config_override JSONB,
    roomtypes_config_override JSONB,
    extras_config_override JSONB,
    deposit_enabled BOOLEAN,
    deposit_percentage INTEGER,
    payment_methods JSONB,
    modal_config_override JSONB,
    longinfo_override TEXT,
    faq JSONB,
    -- New boolean flags for booking control
    enable_booking_url BOOLEAN DEFAULT false,
    trip_is_bookable BOOLEAN DEFAULT true,
    is_sold_out BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 1.3 bookings
-- Main table for all bookings
CREATE TABLE IF NOT EXISTS bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_number TEXT NOT NULL UNIQUE,
    organisation_id UUID NOT NULL REFERENCES organisaties(id) ON DELETE CASCADE,
    trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    main_pilgrim_id UUID REFERENCES pilgrims(id) ON DELETE SET NULL,
    pilgrims_count INTEGER NOT NULL,
    total_amount NUMERIC NOT NULL,
    rooms_amount NUMERIC NOT NULL,
    extras_amount NUMERIC NOT NULL,
    room_selection JSONB NOT NULL,
    extras_selection JSONB,
    payment_method TEXT NOT NULL,
    booking_status TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 1.4 booking_pilgrims
-- All pilgrims in a booking (main booker + additional travelers)
CREATE TABLE IF NOT EXISTS booking_pilgrims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    pilgrim_id UUID REFERENCES pilgrims(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('main', 'additional')),
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    birthdate DATE,
    gender TEXT,
    email TEXT,
    phone TEXT,
    preferred_roomtype TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 1.5 booking_payments
-- Payment records for bookings (Stripe Connect)
CREATE TABLE IF NOT EXISTS booking_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    amount NUMERIC NOT NULL,
    currency TEXT NOT NULL DEFAULT 'EUR',
    payment_type TEXT NOT NULL CHECK (payment_type IN ('full', 'deposit', 'remainder')),
    stripe_payment_intent_id TEXT,
    stripe_checkout_session_id TEXT,
    stripe_charge_id TEXT,
    stripe_status TEXT,
    application_fee_amount NUMERIC,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 1.6 booking_notes
-- Notes on bookings (organizer internal notes)
CREATE TABLE IF NOT EXISTS booking_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note_text TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- =====================================================
-- 2. ALTER EXISTING TABLES
-- =====================================================

-- 2.1 organisaties
-- Add Stripe Connect account ID
ALTER TABLE organisaties
ADD COLUMN IF NOT EXISTS stripe_account_id TEXT;

-- 2.2 room_type_counts
-- Add booking-related columns for pricing and bookability
ALTER TABLE room_type_counts
ADD COLUMN IF NOT EXISTS price_per_person NUMERIC,
ADD COLUMN IF NOT EXISTS is_bookable BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS price_label TEXT;

-- 2.3 pilgrims
-- Make certain columns nullable (remove NOT NULL constraint only)
-- These fields can be filled later in the after-booking flow
ALTER TABLE pilgrims
    ALTER COLUMN nationaliteit DROP NOT NULL,
    ALTER COLUMN geslacht DROP NOT NULL,
    ALTER COLUMN noodcontact_relatie DROP NOT NULL,
    ALTER COLUMN noodcontact_naam DROP NOT NULL,
    ALTER COLUMN noodcontact_mobiel DROP NOT NULL,
    ALTER COLUMN paspoortnummer DROP NOT NULL,
    ALTER COLUMN paspoort_vervaldatum DROP NOT NULL,
    ALTER COLUMN visum_status DROP NOT NULL,
    ALTER COLUMN voorkeursmethode_contact DROP NOT NULL;

-- =====================================================
-- 3. CREATE INDEXES FOR PERFORMANCE
-- =====================================================

-- Indexes for foreign keys and frequently queried columns
CREATE INDEX IF NOT EXISTS idx_organization_booking_settings_organisatie_id 
    ON organization_booking_settings(organisatie_id);

CREATE INDEX IF NOT EXISTS idx_trip_booking_settings_trip_id 
    ON trip_booking_settings(trip_id);

CREATE INDEX IF NOT EXISTS idx_bookings_organisation_id 
    ON bookings(organisation_id);

CREATE INDEX IF NOT EXISTS idx_bookings_trip_id 
    ON bookings(trip_id);

CREATE INDEX IF NOT EXISTS idx_bookings_main_pilgrim_id 
    ON bookings(main_pilgrim_id);

CREATE INDEX IF NOT EXISTS idx_bookings_booking_status 
    ON bookings(booking_status);

CREATE INDEX IF NOT EXISTS idx_bookings_payment_status 
    ON bookings(payment_status);

CREATE INDEX IF NOT EXISTS idx_bookings_booking_number 
    ON bookings(booking_number);

CREATE INDEX IF NOT EXISTS idx_booking_pilgrims_booking_id 
    ON booking_pilgrims(booking_id);

CREATE INDEX IF NOT EXISTS idx_booking_pilgrims_pilgrim_id 
    ON booking_pilgrims(pilgrim_id);

CREATE INDEX IF NOT EXISTS idx_booking_payments_booking_id 
    ON booking_payments(booking_id);

CREATE INDEX IF NOT EXISTS idx_booking_payments_stripe_payment_intent_id 
    ON booking_payments(stripe_payment_intent_id);

CREATE INDEX IF NOT EXISTS idx_booking_notes_booking_id 
    ON booking_notes(booking_id);

CREATE INDEX IF NOT EXISTS idx_booking_notes_user_id 
    ON booking_notes(user_id);

-- =====================================================
-- END OF MIGRATION
-- =====================================================
-- 
-- Next steps (not in this migration):
-- - RLS policies
-- - API endpoints
-- - Functions/triggers
-- =====================================================

