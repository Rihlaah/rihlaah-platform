import { hasAnyRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #819 (sender rule): a platform login is a Rihlaah login with a platform role in any
// company. Its account mails come from Rihlaah, never from a company's own sender.

const PLATFORM_ROLES = ['organizer', 'marketer', 'admin'];

interface RoleRow {
  auth_user_id: string;
  role: string[] | null;
}

/** The logins among these that are platform logins. Throws rather than guessing. */
export async function findPlatformLogins(authUserIds: string[]): Promise<Set<string>> {
  if (authUserIds.length === 0) {
    return new Set();
  }
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('auth_user_id, role')
    .in('auth_user_id', authUserIds)
    .is('login_app_id', null);
  if (error) {
    throw new Error(`platform login lookup failed: ${error.code}`);
  }
  const rows = (data ?? []) as RoleRow[];
  return new Set(
    rows.filter((row) => hasAnyRole(row.role, PLATFORM_ROLES)).map((row) => row.auth_user_id),
  );
}

export async function isPlatformLogin(authUserId: string): Promise<boolean> {
  return (await findPlatformLogins([authUserId])).has(authUserId);
}
