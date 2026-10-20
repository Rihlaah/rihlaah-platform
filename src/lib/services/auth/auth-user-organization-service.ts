import { getSupabaseAdmin } from '@/lib/supabase/admin';

type OrganizationTable = 'users' | 'pilgrims';

async function fetchOrganizationIds(
  table: OrganizationTable,
  authUserId: string,
): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from(table)
    .select('organization_id')
    .eq('auth_user_id', authUserId);

  if (error) {
    throw new Error(`Failed to read organizations of auth user: ${error.message}`);
  }
  return (data ?? []).map((row) => row.organization_id as string);
}

/**
 * True when the auth user already has an account (users or pilgrims row) in
 * other organizations and none in `organizationId`. An account without any
 * row (e.g. left over from a rolled back creation) is not "outside".
 * Several rows in one organization (dependents share the main booker's
 * auth_user_id) are fine: rows are listed, never read as a single row.
 */
export async function isAuthUserOutsideOrganization(
  authUserId: string,
  organizationId: string,
): Promise<boolean> {
  const [userOrganizations, pilgrimOrganizations] = await Promise.all([
    fetchOrganizationIds('users', authUserId),
    fetchOrganizationIds('pilgrims', authUserId),
  ]);
  const organizations = [...userOrganizations, ...pilgrimOrganizations];
  return organizations.length > 0 && !organizations.includes(organizationId);
}
