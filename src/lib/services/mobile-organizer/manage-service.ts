import 'server-only';

import { APP_ORGANIZER_ROLE } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { MobileOrganizerError } from './errors';

import type { MobileOrganizer } from '@/lib/types/mobile-organizer';
import type { MobileOrganizerStatusInput } from '@/lib/validations/account.schema';

/**
 * Card #817: a target is always `(organization_id, id)` and must hold the app
 * organizer role. The status belongs to the row, so it counts for every role on
 * it; a removal takes away this role only.
 */

const COLUMNS =
  'id, first_name, last_name, email, status, role, auth_user_id, last_login, organization_id';

interface Row {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  status: MobileOrganizer['status'];
  role: string[];
  auth_user_id: string | null;
  last_login: string | null;
  organization_id: string;
}

const otherRolesOf = (row: Row) => row.role.filter((role) => role !== APP_ORGANIZER_ROLE);

// `signedIn` is read from this row alone. Whether the login is activated would
// tell that the address already had an account somewhere else.
function toMobileOrganizer(row: Row): MobileOrganizer {
  return {
    id: row.id,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    email: row.email,
    status: row.status,
    signedIn: Boolean(row.last_login),
    otherRoles: otherRolesOf(row),
  };
}

export async function listMobileOrganizers(organizationId: string): Promise<MobileOrganizer[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select(COLUMNS)
    .eq('organization_id', organizationId)
    .contains('role', [APP_ORGANIZER_ROLE])
    .order('created_at', { ascending: false });
  if (error) {
    throw new Error(`Failed to list the mobile organizers: ${error.message}`);
  }
  return ((data ?? []) as Row[]).map(toMobileOrganizer);
}

async function findTarget(userId: string, organizationId: string): Promise<Row> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select(COLUMNS)
    .eq('organization_id', organizationId)
    .eq('id', userId)
    .contains('role', [APP_ORGANIZER_ROLE])
    .maybeSingle();
  if (error) {
    throw new Error(`Failed to look up the mobile organizer: ${error.message}`);
  }
  if (!data) {
    throw new MobileOrganizerError('notFound');
  }
  return data as Row;
}

// Every write repeats the roles that were read, so a role that another request
// adds in between is never overwritten or deleted with the row.
const arrayLiteral = (values: string[]) => `{${values.join(',')}}`;

function assertWritten(
  { data, error }: { data: unknown[] | null; error: { message: string } | null },
  action: 'update' | 'delete',
): void {
  if (error) {
    throw new Error(`Failed to ${action} the mobile organizer: ${error.message}`);
  }
  if (!data?.length) {
    throw new MobileOrganizerError('conflict');
  }
}

async function updateRow(target: Row, patch: Partial<Pick<Row, 'role' | 'status'>>) {
  const result = await getSupabaseAdmin()
    .from('users')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('organization_id', target.organization_id)
    .eq('id', target.id)
    .eq('role', arrayLiteral(target.role))
    .select('id');
  assertWritten(result, 'update');
}

async function deleteRow(target: Row) {
  const result = await getSupabaseAdmin()
    .from('users')
    .delete()
    .eq('organization_id', target.organization_id)
    .eq('id', target.id)
    .eq('role', arrayLiteral(target.role))
    .select('id');
  assertWritten(result, 'delete');
}

export async function setMobileOrganizerStatus(
  userId: string,
  input: MobileOrganizerStatusInput,
): Promise<void> {
  const target = await findTarget(userId, input.organization_id);
  if (otherRolesOf(target).length > 0 && !input.confirm_shared_access) {
    throw new MobileOrganizerError('sharedAccess');
  }
  await updateRow(target, { status: input.status });
}

export async function removeMobileOrganizer(userId: string, organizationId: string) {
  const target = await findTarget(userId, organizationId);
  const remaining = otherRolesOf(target);
  if (remaining.length > 0) {
    await updateRow(target, { role: remaining });
    return;
  }
  await deleteRow(target);
}
