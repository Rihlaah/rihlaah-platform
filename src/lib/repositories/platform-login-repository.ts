import { hasAnyRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #819 (sender rule): a platform login is a Rihlaah login with a platform role in any
// company. Its account mails come from Rihlaah, never from a company's own sender. Same rule as
// the backend: the active rows decide, and a login without an active row counts all its rows.

const PLATFORM_ROLES = ['organizer', 'marketer', 'admin'];

interface RoleRow {
  auth_user_id: string;
  role: string[] | null;
  status: string | null;
}

function hasPlatformRole(rows: RoleRow[]): boolean {
  const active = rows.filter((row) => row.status === 'active');
  const deciding = active.length > 0 ? active : rows;
  return deciding.some((row) => hasAnyRole(row.role, PLATFORM_ROLES));
}

/** The logins among these that are platform logins. Throws rather than guessing. */
export async function findPlatformLogins(authUserIds: string[]): Promise<Set<string>> {
  if (authUserIds.length === 0) {
    return new Set();
  }
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('auth_user_id, role, status')
    .in('auth_user_id', authUserIds)
    .is('login_app_id', null);
  if (error) {
    throw new Error(`platform login lookup failed: ${error.code}`);
  }
  const rows = (data ?? []) as RoleRow[];
  return new Set(
    authUserIds.filter((id) => hasPlatformRole(rows.filter((row) => row.auth_user_id === id))),
  );
}

export async function isPlatformLogin(authUserId: string): Promise<boolean> {
  return (await findPlatformLogins([authUserId])).has(authUserId);
}
