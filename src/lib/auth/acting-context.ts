import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { fetchActingOrgId } from './acting-org';
import { isPlatformLoginRow, type LoginAppRow } from './login-app';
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
  /**
   * Who to record as author/creator on rows the platform writes. Always null
   * for an admin acting through a grant: service-role writes bypass the DB
   * scrub trigger, so the platform must never store the admin's users.id.
   */
  actorId: null;
}

interface AccountRow extends LoginAppRow {
  id: string;
  role: string[] | null;
  organization_id: string | null;
}

async function fetchAccountRows(authUserId: string): Promise<AccountRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, organization_id, login_app_id')
    .eq('auth_user_id', authUserId);
  // An empty list means "organizer", so a failed read must never look like one.
  if (error) {
    throw new Error(`acting context lookup failed: ${error.code}`);
  }
  return ((data ?? []) as AccountRow[]).filter(isPlatformLoginRow);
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
  return {
    id: ctx.adminUserId,
    role: ['organizer'],
    organization_id: ctx.organizationId,
    actorId: null,
  };
}
