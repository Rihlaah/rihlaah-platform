-- ============================================
-- Fix Database Triggers voor Array-Based Roles
-- ============================================
-- Deze triggers moeten array support hebben voor de role kolom

-- ============================================
-- Fix sync_pilgrim_names_to_users() function
-- ============================================
CREATE OR REPLACE FUNCTION sync_pilgrim_names_to_users()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only sync if auth_user_id is set and name fields changed
  IF NEW.auth_user_id IS NOT NULL AND NEW.organisatie_id IS NOT NULL THEN
    -- Check if voornaam or achternaam changed (email is excluded)
    IF (TG_OP = 'UPDATE' AND (
          OLD.voornaam IS DISTINCT FROM NEW.voornaam 
          OR OLD.achternaam IS DISTINCT FROM NEW.achternaam
        ))
       OR TG_OP = 'INSERT' THEN
      
      -- Update public.users with the new names only (NOT email)
      -- IMPORTANT: Also filter by organisatie_id to support multi-org model
      -- IMPORTANT: Use array check for role (role && ARRAY['pilgrim']::text[])
      UPDATE public.users
      SET 
        voornaam = NEW.voornaam,
        achternaam = NEW.achternaam,
        updated_at = NOW()
      WHERE auth_user_id = NEW.auth_user_id
        AND organisatie_id = NEW.organisatie_id
        AND role && ARRAY['pilgrim']::text[]; -- ← FIX: Use array check instead of role = 'pilgrim'
      
      -- Note: Email is NOT synced for pilgrims - email changes are not allowed for security reasons.
      -- The email in public.users.pilgrims should only be set during initial user creation.
      
      -- Log if no row was updated (user might not exist yet, which is okay)
      IF NOT FOUND THEN
        RAISE WARNING 'No matching user found in public.users for auth_user_id: % and organisatie_id: %', NEW.auth_user_id, NEW.organisatie_id;
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- Fix sync_guide_names_to_users() function
-- ============================================
CREATE OR REPLACE FUNCTION sync_guide_names_to_users()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only sync if auth_user_id is set and name/email fields changed
  IF NEW.auth_user_id IS NOT NULL AND NEW.organisatie_id IS NOT NULL THEN
    -- Check if voornaam, achternaam, or email actually changed
    IF (TG_OP = 'UPDATE' AND (
          OLD.voornaam IS DISTINCT FROM NEW.voornaam 
          OR OLD.achternaam IS DISTINCT FROM NEW.achternaam
          OR OLD.email IS DISTINCT FROM NEW.email
        ))
       OR TG_OP = 'INSERT' THEN
      
      -- Update public.users with the new names and email
      -- IMPORTANT: Also filter by organisatie_id to support multi-org model
      -- IMPORTANT: Use array check for role (role && ARRAY['pilgrim', 'guide']::text[])
      UPDATE public.users
      SET 
        voornaam = NEW.voornaam,
        achternaam = NEW.achternaam,
        email = NEW.email,
        updated_at = NOW()
      WHERE auth_user_id = NEW.auth_user_id
        AND organisatie_id = NEW.organisatie_id
        AND role && ARRAY['pilgrim', 'guide']::text[]; -- ← FIX: Use array check instead of role IN ('pilgrim', 'guide')
      
      -- Note: auth.users.email update is NOT done in trigger due to permission restrictions.
      -- This must be done in application code using Supabase Admin API when email is updated.
      -- The trigger will only sync to public.users, and the app will handle auth.users separately.
      
      -- Log if no row was updated (user might not exist yet, which is okay)
      IF NOT FOUND THEN
        RAISE WARNING 'No matching user found in public.users for auth_user_id: % and organisatie_id: %', NEW.auth_user_id, NEW.organisatie_id;
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- Verificatie: Check of triggers zijn aangepast
-- ============================================
SELECT 
    proname AS function_name,
    prosrc AS function_source
FROM pg_proc
WHERE proname IN ('sync_pilgrim_names_to_users', 'sync_guide_names_to_users')
ORDER BY proname;

-- Verwachte output: Beide functies moeten 'role && ARRAY' bevatten in de WHERE clause

