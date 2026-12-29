import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { actingUserFor, type AdminActingContext, resolveActingContext } from './acting-context';
import { isPlatformLoginRow } from './login-app';
import { isActiveOrganizerRow, type OrganizerRowFacts } from './organizer-row';

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The caller as an organizer-capable identity: their own `users` row, or the
 * organizer an admin acts as through its org grant (card #281). Callers still
 * check `canActAsOrganizer(roles)` and the organization themselves.
 */
export interface OrganizerCaller {
  userId: string;
  organizationId: string | null;
  roles: string[];
  /** Author/creator id to store on rows: `userId`, or null for an admin grant. */
  actorId: string | null;
}

interface OwnUserRow extends OrganizerRowFacts {
  id: string;
  organization_id: string | null;
}

/** The active `users` rows of the login; a blocked row gives no rights and no company. */
async function fetchActiveRows(authUserId: string): Promise<OwnUserRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, status, organization_id, login_app_id')
    .eq('auth_user_id', authUserId);
  if (error || !data) {
    return [];
  }
  return (data as OwnUserRow[]).filter((row) => isPlatformLoginRow(row) && row.status === 'active');
}

/**
 * Card #818: the organizer row of the company the request is about. Without such a row the first
 * other row is returned, so the caller's own checks name the reason of the refusal. When no company
 * is given and the login organizes several, none is guessed.
 */
function pickOwnRow(
  rows: OwnUserRow[],
  targetOrganizationId?: string | null,
): OwnUserRow | undefined {
  const organizerRows = rows.filter(isActiveOrganizerRow);
  if (!targetOrganizationId && organizerRows.length > 1) {
    return undefined;
  }
  const targetRow = organizerRows.find((row) => row.organization_id === targetOrganizationId);
  return targetRow ?? organizerRows[0] ?? rows[0];
}

function toCaller(row: OwnUserRow): OrganizerCaller {
  return {
    userId: row.id,
    organizationId: row.organization_id,
    roles: row.role ?? [],
    actorId: row.id,
  };
}

function toAdminCaller(context: AdminActingContext): OrganizerCaller | null {
  if (context.kind !== 'admin-as-org') {
    return null;
  }
  const actingUser = actingUserFor(context);
  return {
    userId: actingUser.id,
    organizationId: actingUser.organization_id,
    roles: actingUser.role,
    actorId: actingUser.actorId,
  };
}

/**
 * Resolve the caller for organizer actions. `userClient` must act with the
 * caller's own session (cookie or bearer client); null counts as no grant.
 * `targetOrganizationId` only chooses between the caller's own companies: the
 * result can be of another one, so every caller of this function compares
 * `organizationId` itself. Returns null when the login has no active row, is
 * an admin without a grant, or organizes several companies and none is given.
 */
export async function resolveOrganizerCaller(
  userClient: SupabaseClient | null,
  authUserId: string,
  targetOrganizationId?: string | null,
): Promise<OrganizerCaller | null> {
  const context = await resolveActingContext(userClient, authUserId);
  if (context.kind !== 'organizer') {
    return toAdminCaller(context);
  }
  const row = pickOwnRow(await fetchActiveRows(authUserId), targetOrganizationId);
  return row ? toCaller(row) : null;
}

/**
 * The cookie-session client, but only when its user is `authUserId` — a
 * service that verified the caller another way must never borrow a grant
 * from a different session.
 */
export async function createCookieUserClientFor(
  authUserId: string,
): Promise<SupabaseClient | null> {
  const userClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await userClient.auth.getUser();
  return user?.id === authUserId ? userClient : null;
}
