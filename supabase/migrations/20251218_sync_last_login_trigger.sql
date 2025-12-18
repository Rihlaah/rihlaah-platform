-- Migration: Sync last_sign_in_at from auth.users to public.users.last_login
-- This trigger automatically updates public.users.last_login whenever a user logs in
-- Created: 2024-12-18

-- ============================================
-- Step 1: Create the trigger function
-- ============================================

CREATE OR REPLACE FUNCTION public.handle_user_login_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Only proceed if last_sign_in_at actually changed
    IF (OLD.last_sign_in_at IS DISTINCT FROM NEW.last_sign_in_at) THEN
        -- Update last_login in public.users for ALL records with this auth_user_id
        -- (supports multi-org setup where one auth user can have multiple public.users records)
        UPDATE public.users
        SET last_login = NEW.last_sign_in_at
        WHERE auth_user_id = NEW.id;
        
        -- Log for debugging (optional, can be removed in production)
        RAISE LOG 'Synced last_login for auth_user_id: %, new value: %', NEW.id, NEW.last_sign_in_at;
    END IF;
    
    RETURN NEW;
END;
$$;

-- Set ownership and add comment
ALTER FUNCTION public.handle_user_login_sync() OWNER TO postgres;

COMMENT ON FUNCTION public.handle_user_login_sync() IS 
'Trigger function that syncs auth.users.last_sign_in_at to public.users.last_login. 
Runs automatically whenever a user logs in via Supabase Auth.
Supports multi-org setup by updating all public.users records with matching auth_user_id.';

-- ============================================
-- Step 2: Create the trigger on auth.users
-- ============================================

-- Drop the trigger if it already exists (for idempotency)
DROP TRIGGER IF EXISTS on_auth_user_login ON auth.users;

-- Create the trigger
-- Fires AFTER UPDATE on auth.users, only when last_sign_in_at changes
CREATE TRIGGER on_auth_user_login
    AFTER UPDATE ON auth.users
    FOR EACH ROW
    WHEN (OLD.last_sign_in_at IS DISTINCT FROM NEW.last_sign_in_at)
    EXECUTE FUNCTION public.handle_user_login_sync();

-- Add comment to the trigger
COMMENT ON TRIGGER on_auth_user_login ON auth.users IS 
'Trigger that fires when a user logs in (last_sign_in_at changes) and syncs the timestamp to public.users.last_login';

-- ============================================
-- Step 3: Backfill existing data (optional)
-- ============================================

-- This updates all existing public.users records with the current last_sign_in_at from auth.users
-- Useful if there are users who have logged in before this migration was applied

UPDATE public.users u
SET last_login = au.last_sign_in_at
FROM auth.users au
WHERE u.auth_user_id = au.id
  AND au.last_sign_in_at IS NOT NULL
  AND (u.last_login IS NULL OR au.last_sign_in_at > u.last_login);

-- ============================================
-- Grant permissions
-- ============================================

-- Grant execute permission to authenticated users (though they won't call it directly)
GRANT EXECUTE ON FUNCTION public.handle_user_login_sync() TO service_role;

