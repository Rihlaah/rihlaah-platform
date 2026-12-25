import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Card #817: one person is never a mobile organizer and an organizer or
 * marketer of the same company. In a company with its own app those are rows on
 * two logins, so the rows are matched by address.
 */
function exactPattern(email: string): string {
  return email.trim().replace(/[\\%_]/g, '\\$&');
}

export interface AddressRow {
  role: string[] | null;
  status: string | null;
}

export async function companyRowsOfAddress(
  organizationId: string,
  email: string,
): Promise<AddressRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('role, status')
    .eq('organization_id', organizationId)
    .ilike('email', exactPattern(email));
  if (error) {
    throw new Error(`Failed to look up the roles of an address: ${error.message}`);
  }
  return (data ?? []) as AddressRow[];
}

export async function companyRolesOfAddress(
  organizationId: string,
  email: string,
): Promise<string[]> {
  const rows = await companyRowsOfAddress(organizationId, email);
  return rows.flatMap((row) => row.role ?? []);
}
