-- =====================================================
-- Migration: Update Discount Code Unique Validation
-- =====================================================
-- Date: 2026-01-03
-- Description: 
--   Removes the hard unique index on discount codes and replaces it
--   with a trigger-based validation that only prevents duplicate
--   ACTIVE codes (not expired, not started in future).
--   Also adds is_active column if it doesn't exist.
-- =====================================================

-- Step 1: Add is_active column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'discount_codes' 
        AND column_name = 'is_active'
    ) THEN
        ALTER TABLE public.discount_codes
        ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true;
        
        COMMENT ON COLUMN public.discount_codes.is_active IS 'Whether this discount code is currently active. Inactive codes can be reused.';
    END IF;
END $$;

-- Step 2: Drop the existing unique index if it exists
DROP INDEX IF EXISTS public.idx_unique_code_per_org;
DROP INDEX IF EXISTS public.discount_codes_organisatie_id_code_key;
DROP INDEX IF EXISTS public.discount_codes_organisatie_id_code_idx;

-- Step 3: Create function to check for duplicate active codes
CREATE OR REPLACE FUNCTION public.check_unique_active_discount_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_conflicting_count INTEGER;
    v_is_new_code_active BOOLEAN;
BEGIN
    -- Determine if the NEW code is active
    -- Active = is_active = true AND (expires_at IS NULL OR expires_at > NOW())
    v_is_new_code_active := NEW.is_active = true 
        AND (NEW.expires_at IS NULL OR NEW.expires_at > NOW());

    -- Only check for conflicts if the NEW code itself is active
    -- If we're deactivating a code, we don't need to check for conflicts
    IF v_is_new_code_active THEN
        -- Check if there's another active code with the same name (case-insensitive)
        SELECT COUNT(*)
        INTO v_conflicting_count
        FROM public.discount_codes
        WHERE organisatie_id = NEW.organisatie_id
          AND UPPER(code) = UPPER(NEW.code)
          AND id != NEW.id  -- Exclude the current record (for UPDATE operations)
          AND is_active = true
          AND (expires_at IS NULL OR expires_at > NOW());

        -- If a conflict is found, raise an exception
        IF v_conflicting_count > 0 THEN
            RAISE EXCEPTION 'DUPLICATE_ACTIVE_CODE: Een actieve kortingscode met deze naam bestaat al voor deze organisatie.'
                USING ERRCODE = '23505';  -- unique_violation error code
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- Step 4: Create trigger
DROP TRIGGER IF EXISTS trg_check_unique_active_discount_code ON public.discount_codes;

CREATE TRIGGER trg_check_unique_active_discount_code
    BEFORE INSERT OR UPDATE ON public.discount_codes
    FOR EACH ROW
    EXECUTE FUNCTION public.check_unique_active_discount_code();

-- Step 5: Add comment
COMMENT ON FUNCTION public.check_unique_active_discount_code() IS 'Validates that no two active discount codes with the same name (case-insensitive) exist for the same organization. Allows reuse of code names for inactive/expired codes.';

-- Step 6: Grant execute permission
GRANT EXECUTE ON FUNCTION public.check_unique_active_discount_code() TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_unique_active_discount_code() TO service_role;

