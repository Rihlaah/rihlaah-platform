-- ============================================
-- Delete orphaned user completely
-- Auth User ID: 71e8977f-1ec5-4f58-ba36-d787af864508
-- ============================================
-- ⚠️ BELANGRIJK: Dit script verwijdert ALLE data voor deze user!
-- Maak eerst een backup en voer check-user-before-delete.sql uit om te zien wat er verwijderd wordt.

DO $$
DECLARE
    v_auth_user_id UUID := '71e8977f-1ec5-4f58-ba36-d787af864508';
    v_guide_id UUID;
    v_organisatie_id UUID;
    v_profielfoto_url TEXT;
    deleted_count INTEGER;
BEGIN
    RAISE NOTICE 'Starting deletion for auth_user_id: %', v_auth_user_id;
    
    -- Step 1: Get guide information before deletion
    SELECT id, organisatie_id, profielfoto_url 
    INTO v_guide_id, v_organisatie_id, v_profielfoto_url
    FROM public.guides
    WHERE auth_user_id = v_auth_user_id
    LIMIT 1;
    
    IF v_guide_id IS NOT NULL THEN
        RAISE NOTICE 'Found guide record: % (organisatie_id: %)', v_guide_id, v_organisatie_id;
        
        -- Step 2: Delete guide documents from storage (if any)
        -- Note: Storage deletion must be done via API or Supabase Dashboard
        -- This script only deletes database records
        RAISE NOTICE 'Note: Storage files (guide-photos, guide-documents) must be deleted manually via Supabase Dashboard or API';
        RAISE NOTICE 'Profile photo URL: %', v_profielfoto_url;
        
        -- Step 3: Update trips that reference this guide (set begeleider_id to NULL)
        UPDATE public.trips
        SET begeleider_id = NULL
        WHERE begeleider_id = v_guide_id;
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
        IF deleted_count > 0 THEN
            RAISE NOTICE 'Updated % trip(s) to remove begeleider_id reference', deleted_count;
        END IF;
        
        -- Step 4: Delete from groups (if guide is assigned to any groups)
        DELETE FROM public.groups
        WHERE guide_id = v_guide_id;
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
        IF deleted_count > 0 THEN
            RAISE NOTICE 'Deleted % group assignments', deleted_count;
        END IF;
        
        -- Step 5: Delete guide record
        DELETE FROM public.guides
        WHERE auth_user_id = v_auth_user_id;
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
        IF deleted_count > 0 THEN
            RAISE NOTICE 'Deleted % guide record(s)', deleted_count;
        END IF;
    ELSE
        RAISE NOTICE 'No guide record found for this auth_user_id';
    END IF;
    
    -- Step 6: Delete from public.users (if exists)
    DELETE FROM public.users
    WHERE auth_user_id = v_auth_user_id;
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    IF deleted_count > 0 THEN
        RAISE NOTICE 'Deleted % user record(s) from public.users', deleted_count;
    END IF;
    
    -- Step 7: Delete from auth.users
    -- Note: This requires admin privileges and must be done via Supabase Admin API
    -- The database trigger cleanup_specific_orphan_auth_user() should handle this,
    -- but if it doesn't, you'll need to delete manually via Supabase Dashboard or API
    RAISE NOTICE 'Note: auth.users deletion should be handled automatically by database trigger';
    RAISE NOTICE 'If auth.users record still exists after this script, delete it manually via Supabase Dashboard or API';
    
    RAISE NOTICE 'Deletion complete for auth_user_id: %', v_auth_user_id;
    
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error during deletion: %', SQLERRM;
END $$;

-- Verification: Check if everything is deleted
SELECT 
    'public.users' AS table_name,
    COUNT(*) AS remaining_records
FROM public.users
WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508'

UNION ALL

SELECT 
    'public.guides' AS table_name,
    COUNT(*) AS remaining_records
FROM public.guides
WHERE auth_user_id = '71e8977f-1ec5-4f58-ba36-d787af864508'

UNION ALL

SELECT 
    'auth.users' AS table_name,
    COUNT(*) AS remaining_records
FROM auth.users
WHERE id = '71e8977f-1ec5-4f58-ba36-d787af864508';

-- All counts should be 0 after successful deletion

