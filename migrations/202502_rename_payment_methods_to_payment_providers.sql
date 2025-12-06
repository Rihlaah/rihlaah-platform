-- =====================================================
-- Refactoring: Rename payment_methods to payment_providers
-- =====================================================
-- This refactoring renames payment_methods to payment_providers
-- to avoid confusion with payment_method (which refers to "Aanbetaling vs Volledig")
-- 
-- Changes:
-- - organization_booking_settings.payment_methods_default -> payment_providers_default
-- - trip_booking_settings.payment_methods -> payment_providers
-- =====================================================

-- Step 1: Rename column in organization_booking_settings
ALTER TABLE public.organization_booking_settings
RENAME COLUMN payment_methods_default TO payment_providers_default;

-- Step 2: Rename column in trip_booking_settings
ALTER TABLE public.trip_booking_settings
RENAME COLUMN payment_methods TO payment_providers;

-- Step 3: Update any comments if they exist
COMMENT ON COLUMN public.organization_booking_settings.payment_providers_default IS 
'Default payment providers (iDEAL, Bancontact, etc.) configuration at organization level. JSONB format.';

COMMENT ON COLUMN public.trip_booking_settings.payment_providers IS 
'Trip-specific payment providers (iDEAL, Bancontact, etc.) override. JSONB format. Takes precedence over organization default.';

-- Note: RLS policies and triggers should not need updates as they typically
-- don't reference column names directly, but if any exist, they will continue to work
-- since we're only renaming the column, not changing its structure or constraints.

