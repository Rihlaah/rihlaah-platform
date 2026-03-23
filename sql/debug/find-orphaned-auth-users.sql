-- Find orphaned auth users: users in auth.users but not in public.users
-- This script helps identify auth users that exist but have no corresponding record in public.users

-- Method 1: Simple query (if you have direct access to auth.users)
-- Note: This requires service role permissions or running in Supabase SQL Editor
SELECT 
  au.id as auth_user_id,
  au.email,
  au.created_at as auth_created_at,
  au.last_sign_in_at,
  au.email_confirmed_at,
  au.raw_user_meta_data->>'voornaam' as voornaam_from_metadata,
  au.raw_user_meta_data->>'achternaam' as achternaam_from_metadata,
  'Auth user without public.users record' as status
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.id IS NULL
ORDER BY au.created_at DESC;

-- Method 2: Get count summary
SELECT 
  COUNT(*) as orphaned_auth_users_count
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.id IS NULL;

-- Method 3: Compare both directions - also find public.users without auth.users
-- This helps identify data inconsistencies in both directions

-- Orphaned auth users (in auth.users, not in public.users)
SELECT 
  'Orphaned auth users' as category,
  COUNT(*) as count
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.id IS NULL

UNION ALL

-- Orphaned public.users (in public.users, not in auth.users)
SELECT 
  'Orphaned public.users' as category,
  COUNT(*) as count
FROM public.users pu
LEFT JOIN auth.users au ON pu.auth_user_id = au.id
WHERE au.id IS NULL;

-- Method 4: Detailed comparison with email matching (in case auth_user_id doesn't match)
SELECT 
  au.id as auth_user_id,
  au.email as auth_email,
  au.created_at as auth_created_at,
  pu.id as public_user_id,
  pu.email as public_email,
  pu.role,
  CASE 
    WHEN pu.id IS NULL THEN 'In auth.users only'
    WHEN au.id IS NULL THEN 'In public.users only'
    WHEN au.id != pu.auth_user_id THEN 'ID mismatch'
    ELSE 'Match found'
  END as status
FROM auth.users au
FULL OUTER JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.id IS NULL OR au.id IS NULL OR au.id != pu.auth_user_id
ORDER BY au.created_at DESC NULLS LAST;

-- Method 5: Find specific case - auth users that should have public.users records
-- (auth users created in last X days without corresponding public.users)
SELECT 
  au.id as auth_user_id,
  au.email,
  au.created_at,
  EXTRACT(EPOCH FROM (NOW() - au.created_at)) / 86400 as days_since_creation
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.auth_user_id
WHERE pu.id IS NULL
  AND au.created_at > NOW() - INTERVAL '30 days'  -- Last 30 days
ORDER BY au.created_at DESC;

