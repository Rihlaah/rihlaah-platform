-- Migrate to using only users.last_login for all user types
-- This makes the system consistent across all roles

-- Step 1: Copy existing data from guides.laatste_app_login to users.last_login
UPDATE public.users u
SET last_login = g.laatste_app_login
FROM public.guides g
WHERE u.auth_user_id = g.auth_user_id
AND g.laatste_app_login IS NOT NULL
AND (u.last_login IS NULL OR g.laatste_app_login > u.last_login);

-- Step 2: Copy existing data from pilgrims.laatste_app_login to users.last_login
UPDATE public.users u
SET last_login = p.laatste_app_login
FROM public.pilgrims p
WHERE u.auth_user_id = p.auth_user_id
AND p.laatste_app_login IS NOT NULL
AND (u.last_login IS NULL OR p.laatste_app_login > u.last_login);

-- Step 3: Drop the laatste_app_login column from guides table
ALTER TABLE public.guides
DROP COLUMN IF EXISTS laatste_app_login;

-- Step 4: Drop the laatste_app_login column from pilgrims table
ALTER TABLE public.pilgrims
DROP COLUMN IF EXISTS laatste_app_login;

-- Step 5: Update the update_user_last_login function to only update users table
CREATE OR REPLACE FUNCTION public.update_user_last_login(user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Update last_login in users table for all user types
    UPDATE public.users
    SET last_login = NOW()
    WHERE auth_user_id = user_id;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.update_user_last_login(UUID) TO authenticated;

-- Step 6: Add helpful comment
COMMENT ON FUNCTION public.update_user_last_login IS 'Updates last_login timestamp in users table for all user roles (admin, organisator, guide, pilgrim)';

