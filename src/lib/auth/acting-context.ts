import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { resolvePlatformAccess } from './platform-access';

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Who the caller acts as on the platform (card #281):
 * - `organizer`: a normal account; its own `users` rows decide what it may do.
 * - `admin-as-org`: an admin holding an `admin_org_sessions` grant for this
 *   auth session; it acts as an organizer of exactly `organizationId`.
 * - `admin-no-grant`: an admin without a grant; must pick an org first (403).
 */
export type ActingContext =
  | { kind: 'organizer'; roles: string[] }
  | { kind: 'admin-as-org'; organizationId: string; adminUserId: string }
  | { kind: 'admin-no-grant' };

export type AdminAsOrgContext = Extract<ActingContext, { kind: 'admin-as-org' }>;

export type AdminActingContext = Exclude<ActingContext, { kind: 'organizer' }>;

export interface ActingUser {
  id: string;
  role: string[];
  organization_id: string;
}

interface AccountRow {
  id: string;
  role: string[] | null;
  organization_id: string | null;
}

async function fetchAccountRows(authUserId: string): Promise<AccountRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, organization_id')
    .eq('auth_user_id', authUserId);
  if (error || !data) {
    return [];
  }
  return data as AccountRow[];
}

/**
 * The org the caller's admin grant covers in THIS auth session. Needs the
 * USER's session client (the RPC keys on `auth.uid()` + the JWT session id);
 * no client or any RPC error counts as "no grant".
 */
export async function fetchActingOrgId(userClient: SupabaseClient | null): Promise<string | null> {
  if (!userClient) {
    return null;
  }
  const { data, error } = await userClient.rpc('current_acting_org_id');
  if (error || typeof data !== 'string' || data.length === 0) {
    return null;
  }
  return data;
}

/** The admin's own `users.id`: the org-less admin row, else the first row. */
function pickAdminUserId(rows: AccountRow[]): string | null {
  const orgLessRow = rows.find((row) => row.organization_id === null);
  return (orgLessRow ?? rows[0])?.id ?? null;
}

async function resolveAdminContext(
  userClient: SupabaseClient | null,
  rows: AccountRow[],
): Promise<ActingContext> {
  const organizationId = await fetchActingOrgId(userClient);
  const adminUserId = pickAdminUserId(rows);
  if (!organizationId || !adminUserId) {
    return { kind: 'admin-no-grant' };
  }
  return { kind: 'admin-as-org', organizationId, adminUserId };
}

/** `userClient` must act with the caller's own session; null means no grant. */
export async function resolveActingContext(
  userClient: SupabaseClient | null,
  authUserId: string,
): Promise<ActingContext> {
  const rows = await fetchAccountRows(authUserId);
  const roles = rows.flatMap((row) => row.role ?? []);
  const access = resolvePlatformAccess(roles);
  if (access.allowed && access.requiresOrgGrant) {
    return resolveAdminContext(userClient, rows);
  }
  return { kind: 'organizer', roles };
}

/** The synthetic organizer an admin acts as while its grant is active. */
export function actingUserFor(ctx: AdminAsOrgContext): ActingUser {
  return { id: ctx.adminUserId, role: ['organizer'], organization_id: ctx.organizationId };
}
