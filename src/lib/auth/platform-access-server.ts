import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { isPlatformLoginRow, type LoginAppRow } from './login-app';
import { resolvePlatformAccess } from './platform-access';

interface AccountRow extends LoginAppRow {
  role: string[] | null;
}

/** All `users` rows of an auth user: a multi-org account has one per organization. */
async function fetchAccountRows(authUserId: string): Promise<AccountRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('role, login_app_id')
    .eq('auth_user_id', authUserId);
  if (error || !data) {
    return [];
  }
  return data as AccountRow[];
}

/**
 * Server-side check of the platform access policy for an auth user. Since
 * card #281 an account holding `admin` passes here too; whether it holds an
 * admin org grant (and for which organization) is checked by the shared
 * session guards through `acting-context.ts`, not here. The login of a company's
 * own app (card #817) is refused, whatever roles its rows hold.
 */
export async function isAccountAllowedOnPlatform(authUserId: string): Promise<boolean> {
  const rows = await fetchAccountRows(authUserId);
  if (!rows.every(isPlatformLoginRow)) {
    return false;
  }
  return resolvePlatformAccess(rows.flatMap((row) => row.role ?? [])).allowed;
}
