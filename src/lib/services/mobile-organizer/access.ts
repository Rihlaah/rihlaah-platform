import 'server-only';

import { serverMessage } from '@/lib/i18n/server/server-messages';
import {
  assertOrgMembership,
  type AuthenticatedUser,
  OrgAccessError,
} from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const HTTP_FORBIDDEN = 403;

async function isActiveRow(userId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('status')
    .eq('id', userId)
    .maybeSingle();
  return !error && data?.status === 'active';
}

/**
 * The caller is an active organizer of this company (`canActAsOrganizer`), or an
 * admin acting for it through a grant. Throws `OrgAccessError` otherwise.
 */
export async function assertActiveOrganizer(organizationId: string): Promise<AuthenticatedUser> {
  const actor = await assertOrgMembership(organizationId);
  if (actor.actingAsAdmin || (await isActiveRow(actor.dbUserId))) {
    return actor;
  }
  throw new OrgAccessError(await serverMessage('access.forbidden'), HTTP_FORBIDDEN);
}
