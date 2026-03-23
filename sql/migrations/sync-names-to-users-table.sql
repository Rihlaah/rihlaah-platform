-- ============================================
-- Sync Names (and Email for guides only) from pilgrims/guides to public.users
-- ============================================
-- This script creates database triggers to automatically synchronize
-- voornaam and achternaam from pilgrims and guides tables to public.users.
-- For guides, email is also synced. For pilgrims, email is NOT synced for security reasons.
-- This ensures data consistency: pilgrims and guides are the source of truth,
-- and public.users is automatically kept in sync.
--
-- Note: This only applies to 'guide' and 'pilgrim' roles.
-- For 'admin' and 'organisator' roles, names and email stay in public.users.

-- ============================================
-- Step 1: Function to sync pilgrim names to users table
-- ============================================
-- NOTE: Email is NOT synced for pilgrims - email changes are not allowed for security reasons
CREATE OR REPLACE FUNCTION sync_pilgrim_names_to_users()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only sync if auth_user_id is set and name fields changed
  IF NEW.auth_user_id IS NOT NULL THEN
    -- Check if voornaam or achternaam changed (email is excluded)
    IF (TG_OP = 'UPDATE' AND (
          OLD.voornaam IS DISTINCT FROM NEW.voornaam 
          OR OLD.achternaam IS DISTINCT FROM NEW.achternaam
        ))
       OR TG_OP = 'INSERT' THEN
      
      -- Update public.users with the new names only (NOT email)
      UPDATE public.users
      SET 
        voornaam = NEW.voornaam,
        achternaam = NEW.achternaam,
        updated_at = NOW()
      WHERE auth_user_id = NEW.auth_user_id
        AND role = 'pilgrim'; -- Only update for pilgrim role
      
      -- Note: Email is NOT synced for pilgrims - email changes are not allowed for security reasons.
      -- The email in public.users.pilgrims should only be set during initial user creation.
      
      -- Log if no row was updated (user might not exist yet, which is okay)
      IF NOT FOUND THEN
        RAISE WARNING 'No matching user found in public.users for auth_user_id: %', NEW.auth_user_id;
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- Step 2: Function to sync guide names to users table
-- ============================================
CREATE OR REPLACE FUNCTION sync_guide_names_to_users()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only sync if auth_user_id is set and name/email fields changed
  IF NEW.auth_user_id IS NOT NULL THEN
    -- Check if voornaam, achternaam, or email actually changed
    IF (TG_OP = 'UPDATE' AND (
          OLD.voornaam IS DISTINCT FROM NEW.voornaam 
          OR OLD.achternaam IS DISTINCT FROM NEW.achternaam
          OR OLD.email IS DISTINCT FROM NEW.email
        ))
       OR TG_OP = 'INSERT' THEN
      
      -- Update public.users with the new names and email
      UPDATE public.users
      SET 
        voornaam = NEW.voornaam,
        achternaam = NEW.achternaam,
        email = NEW.email,
        updated_at = NOW()
      WHERE auth_user_id = NEW.auth_user_id
        AND role IN ('pilgrim', 'guide'); -- Only update for these roles
      
      -- Note: auth.users.email update is NOT done in trigger due to permission restrictions.
      -- This must be done in application code using Supabase Admin API when email is updated.
      -- The trigger will only sync to public.users, and the app will handle auth.users separately.
      
      -- Log if no row was updated (user might not exist yet, which is okay)
      IF NOT FOUND THEN
        RAISE WARNING 'No matching user found in public.users for auth_user_id: %', NEW.auth_user_id;
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- Step 3: Drop existing triggers if they exist
-- ============================================
DROP TRIGGER IF EXISTS sync_pilgrim_names_to_users_trigger ON public.pilgrims;
DROP TRIGGER IF EXISTS sync_guide_names_to_users_trigger ON public.guides;

-- ============================================
-- Step 4: Create triggers for pilgrims table
-- ============================================
-- NOTE: Email is NOT included in the trigger - email changes are not allowed for pilgrims
CREATE TRIGGER sync_pilgrim_names_to_users_trigger
  AFTER INSERT OR UPDATE OF voornaam, achternaam ON public.pilgrims
  FOR EACH ROW
  EXECUTE FUNCTION sync_pilgrim_names_to_users();

-- ============================================
-- Step 5: Create triggers for guides table
-- ============================================
CREATE TRIGGER sync_guide_names_to_users_trigger
  AFTER INSERT OR UPDATE OF voornaam, achternaam, email ON public.guides
  FOR EACH ROW
  EXECUTE FUNCTION sync_guide_names_to_users();

-- ============================================
-- Step 6: Sync existing data (one-time update)
-- ============================================
-- Update existing pilgrims' names (NOT email) in public.users
-- NOTE: Email is NOT synced for pilgrims - email changes are not allowed for security reasons
UPDATE public.users u
SET 
  voornaam = p.voornaam,
  achternaam = p.achternaam,
  updated_at = NOW()
FROM public.pilgrims p
WHERE u.auth_user_id = p.auth_user_id
  AND u.role = 'pilgrim'
  AND (u.voornaam IS DISTINCT FROM p.voornaam 
       OR u.achternaam IS DISTINCT FROM p.achternaam);

-- Update existing guides' names and email in public.users
UPDATE public.users u
SET 
  voornaam = g.voornaam,
  achternaam = g.achternaam,
  email = g.email,
  updated_at = NOW()
FROM public.guides g
WHERE u.auth_user_id = g.auth_user_id
  AND u.role = 'guide'
  AND (u.voornaam IS DISTINCT FROM g.voornaam 
       OR u.achternaam IS DISTINCT FROM g.achternaam
       OR u.email IS DISTINCT FROM g.email);

-- Note: Sync to auth.users is NOT done in SQL due to permission restrictions.
-- This must be done via Supabase Admin API in application code.
-- The one-time sync queries below are commented out - run them separately if needed
-- with appropriate permissions, or handle via application code.

-- Sync existing pilgrims' email to auth.users (run separately with service role if needed)
-- UPDATE auth.users au
-- SET 
--   email = p.email,
--   updated_at = NOW()
-- FROM public.pilgrims p
-- WHERE au.id = p.auth_user_id
--   AND p.email IS NOT NULL
--   AND (au.email IS DISTINCT FROM p.email);

-- Sync existing guides' email to auth.users (run separately with service role if needed)
-- UPDATE auth.users au
-- SET 
--   email = g.email,
--   updated_at = NOW()
-- FROM public.guides g
-- WHERE au.id = g.auth_user_id
--   AND g.email IS NOT NULL
--   AND (au.email IS DISTINCT FROM g.email);

-- ============================================
-- Step 7: Verify the triggers are working
-- ============================================
-- You can test the triggers by running:
-- UPDATE public.pilgrims SET voornaam = 'Test' WHERE id = '<some-pilgrim-id>';
-- SELECT voornaam, achternaam, email FROM public.users WHERE auth_user_id = (SELECT auth_user_id FROM public.pilgrims WHERE id = '<some-pilgrim-id>');
--
-- NOTE: Email sync for pilgrims is disabled for security reasons.
-- Email should only be set during initial user creation.
--
-- Or for guides:
-- UPDATE public.guides SET voornaam = 'Test' WHERE id = '<some-guide-id>';
-- SELECT voornaam, achternaam, email FROM public.users WHERE auth_user_id = (SELECT auth_user_id FROM public.guides WHERE id = '<some-guide-id>');

