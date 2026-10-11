import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { resolvePlatformAccess } from './platform-access';

/**
 * Every role an auth user holds, across all of their organization rows
 * (a multi-org account has one `users` row per organization).
 */
async function fetchAccountRoles(authUserId: string): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('role')
    .eq('auth_user_id', authUserId);
  if (error || !data) {
    return [];
  }
  return data.flatMap((row: { role: string[] | null }) => row.role ?? []);
}

/**
 * Server-side check of the platform access policy for an auth user. Shared
 * session guards call this so an account holding `admin` on ANY of its
 * organization rows gets nothing from an API route or Server Action.
 */
export async function isAccountAllowedOnPlatform(authUserId: string): Promise<boolean> {
  return resolvePlatformAccess(await fetchAccountRoles(authUserId)).allowed;
}
