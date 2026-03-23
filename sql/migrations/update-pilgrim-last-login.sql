-- Update the update_user_last_login function to also update pilgrims table
CREATE OR REPLACE FUNCTION public.update_user_last_login(user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Update last_login in users table
    UPDATE public.users
    SET last_login = NOW()
    WHERE auth_user_id = user_id;
    
    -- Update laatste_app_login in pilgrims table if user is a pilgrim
    UPDATE public.pilgrims
    SET laatste_app_login = NOW()
    WHERE auth_user_id = user_id;
    
    -- Update laatste_app_login in guides table if user is a guide
    UPDATE public.guides
    SET laatste_app_login = NOW()
    WHERE auth_user_id = user_id;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.update_user_last_login(UUID) TO authenticated;

