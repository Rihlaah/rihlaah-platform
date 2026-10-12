import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { actingUserFor, type AdminActingContext, resolveActingContext } from './acting-context';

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

interface OwnUserRow {
  id: string;
  role: string[] | null;
  organization_id: string | null;
}

/** The caller's own `users` row; `.single()` as before (one row per account). */
async function fetchOwnUserRow(authUserId: string): Promise<OrganizerCaller | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, organization_id')
    .eq('auth_user_id', authUserId)
    .single();
  if (error || !data) {
    return null;
  }
  const row = data as OwnUserRow;
  return {
    userId: row.id,
    organizationId: row.organization_id,
    roles: row.role ?? [],
    actorId: row.id,
  };
}

function toAdminCaller(
  context: AdminActingContext,
  targetOrganizationId?: string | null,
): OrganizerCaller | null {
  if (context.kind !== 'admin-as-org') {
    return null;
  }
  if (targetOrganizationId && targetOrganizationId !== context.organizationId) {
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
 * Returns null when the caller has no row, or is an admin without a grant /
 * with a grant for another org than `targetOrganizationId`.
 */
export async function resolveOrganizerCaller(
  userClient: SupabaseClient | null,
  authUserId: string,
  targetOrganizationId?: string | null,
): Promise<OrganizerCaller | null> {
  const context = await resolveActingContext(userClient, authUserId);
  if (context.kind !== 'organizer') {
    return toAdminCaller(context, targetOrganizationId);
  }
  return fetchOwnUserRow(authUserId);
}

/**
 * The actor to store for a write whose actor id the client supplied: null
 * while the cookie session belongs to an admin (it may act only through an
 * org grant, and its users.id must never land on org data), else unchanged.
 */
export async function attributableActorId(clientActorId: string): Promise<string | null> {
  const userClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) {
    return clientActorId;
  }
  const context = await resolveActingContext(userClient, user.id);
  return context.kind === 'organizer' ? clientActorId : null;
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
