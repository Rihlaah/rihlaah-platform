// eslint-disable-next-line no-restricted-imports -- anon client needed to verify bearer tokens
import { createClient } from '@supabase/supabase-js';

import { canActAsOrganizer, resolvePlatformAccess } from '@/lib/auth/platform-access';
import { hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface AuthenticatedUser {
  authUserId: string;
  dbUserId: string;
  role: string[];
  organizationId: string;
}

export interface AuthGuardResult {
  user: AuthenticatedUser | null;
  error: string | null;
  status: number;
}

function createAnonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(url, anonKey);
}

const BEARER_PREFIX = 'Bearer ';
const BEARER_PREFIX_LENGTH = BEARER_PREFIX.length;

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader || !authHeader.startsWith(BEARER_PREFIX)) {
    return null;
  }
  return authHeader.substring(BEARER_PREFIX_LENGTH);
}

async function verifyBearerToken(token: string): Promise<string | null> {
  const anonClient = createAnonClient();
  const {
    data: { user },
    error,
  } = await anonClient.auth.getUser(token);
  if (error || !user) {
    return null;
  }
  return user.id;
}

async function fetchDbUser(authUserId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, organization_id')
    .eq('auth_user_id', authUserId)
    .single();
  if (error || !data) {
    return null;
  }
  return data;
}

export async function guardOrganizer(authHeader: string | null): Promise<AuthGuardResult> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    return { user: null, error: 'Unauthorized - No authorization token found', status: 401 };
  }

  const authUserId = await verifyBearerToken(token);
  if (!authUserId) {
    return { user: null, error: 'Unauthorized', status: 401 };
  }

  const dbUser = await fetchDbUser(authUserId);
  if (!dbUser) {
    return { user: null, error: 'Unauthorized - User not found in database', status: 401 };
  }

  const hasPlatformAccess = await isPlatformAccessAllowed(authUserId);
  if (!hasPlatformAccess || !canActAsOrganizer(dbUser.role)) {
    return { user: null, error: 'Unauthorized - Organizer access required', status: 403 };
  }

  return {
    user: {
      authUserId,
      dbUserId: dbUser.id,
      role: dbUser.role,
      organizationId: dbUser.organization_id,
    },
    error: null,
    status: 200,
  };
}

export function isOrganizerFromDifferentOrg(
  userRole: string[],
  userOrganizationId: string,
  targetOrganizationId: string,
): boolean {
  return hasRole(userRole, 'organizer') && userOrganizationId !== targetOrganizationId;
}

export class TripNotFoundOrForbidden extends Error {
  constructor() {
    super('Trip not found in your organization');
    this.name = 'TripNotFoundOrForbidden';
  }
}

/**
 * Raised by the generic org-ownership guards (`assertOrgMembership`,
 * `assertAccommodationOwnership`). Carries a client-safe message + HTTP status
 * so route handlers can translate it into a response without leaking internals.
 */
export class OrgAccessError extends Error {
  readonly status: number;
  readonly publicMessage: string;

  constructor(publicMessage: string, status: number) {
    super(publicMessage);
    this.name = 'OrgAccessError';
    this.publicMessage = publicMessage;
    this.status = status;
  }
}

async function fetchAuthUserId(): Promise<string | null> {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  return user?.id ?? null;
}

async function fetchDbUserForOrganization(authUserId: string, organizationId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, organization_id')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error || !data) {
    return null;
  }
  return data;
}

type DbUserRow = { id: string; role: string[]; organization_id: string };

async function fetchAllDbUserRows(authUserId: string): Promise<DbUserRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, organization_id')
    .eq('auth_user_id', authUserId);
  if (error || !data) {
    return [];
  }
  return data;
}

// The platform access policy looks at every role the account holds, across
// all of its organization rows — an admin role on any row denies the account.
function isAccountAllowedOnPlatform(rows: DbUserRow[]): boolean {
  const accountRoles = rows.flatMap((row) => row.role ?? []);
  return resolvePlatformAccess(accountRoles).allowed;
}

async function isPlatformAccessAllowed(authUserId: string): Promise<boolean> {
  return isAccountAllowedOnPlatform(await fetchAllDbUserRows(authUserId));
}

async function fetchTripOrganizationId(tripId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('organization_id')
    .eq('id', tripId)
    .single();

  if (error || !data) {
    return null;
  }
  return data.organization_id;
}

function toAuthenticatedUser(
  authUserId: string,
  dbUser: { id: string; role: string[]; organization_id: string },
): AuthenticatedUser {
  return {
    authUserId,
    dbUserId: dbUser.id,
    role: dbUser.role,
    organizationId: dbUser.organization_id,
  };
}

/**
 * Resolve the cookie-session caller's membership in `organizationId`.
 * Returns the authenticated user when they are an organizer in that org and
 * the account passes the platform access policy. `admin` grants nothing here
 * (card #279). Returns null otherwise.
 */
async function resolveOrgMember(
  authUserId: string,
  organizationId: string,
): Promise<AuthenticatedUser | null> {
  if (!(await isPlatformAccessAllowed(authUserId))) {
    return null;
  }

  const orgScopedDbUser = await fetchDbUserForOrganization(authUserId, organizationId);
  if (orgScopedDbUser && canActAsOrganizer(orgScopedDbUser.role)) {
    return toAuthenticatedUser(authUserId, orgScopedDbUser);
  }

  return null;
}

export async function assertTripOwnership(tripId: string): Promise<AuthenticatedUser> {
  const authUserId = await fetchAuthUserId();
  if (!authUserId) {
    throw new TripNotFoundOrForbidden();
  }

  const tripOrganizationId = await fetchTripOrganizationId(tripId);
  if (!tripOrganizationId) {
    throw new TripNotFoundOrForbidden();
  }

  const member = await resolveOrgMember(authUserId, tripOrganizationId);
  if (member) {
    return member;
  }

  throw new TripNotFoundOrForbidden();
}

/**
 * Generic cookie-session tenant guard for any org-scoped resource.
 *
 * Resolves the caller from the Supabase cookie session (the same session
 * `middleware.ts` already validated for non-public routes) and requires them to
 * be an organizer in `organizationId`; an account holding `admin` is denied by
 * the platform access policy. Throws `OrgAccessError` (401 when there is no session, 403 when the
 * caller is not a member) so the handler never leaks why access was denied.
 *
 * Use this in `[id]`/`[documentId]`/`[noteId]` handlers that currently trust the
 * raw path id against the service-role client: resolve the resource's
 * `organization_id`, then `await assertOrgMembership(orgId)` before mutating.
 */
export async function assertOrgMembership(organizationId: string): Promise<AuthenticatedUser> {
  const authUserId = await fetchAuthUserId();
  if (!authUserId) {
    throw new OrgAccessError('Unauthorized', HTTP_UNAUTHORIZED);
  }

  const member = await resolveOrgMember(authUserId, organizationId);
  if (member) {
    return member;
  }

  throw new OrgAccessError('Forbidden', HTTP_FORBIDDEN);
}

/**
 * Cookie-session staff guard for routes that are not scoped to one resource
 * (e.g. creating an auth user, uploading a shared attachment). Requires the
 * caller to be an organizer in at least one org — a pilgrim-only session and
 * any account holding `admin` are rejected. Returns one of the caller's
 * organizer user rows. Throws `OrgAccessError` (401 no session / 403 not staff).
 */
export async function assertOrganizerSession(): Promise<AuthenticatedUser> {
  const authUserId = await fetchAuthUserId();
  if (!authUserId) {
    throw new OrgAccessError('Unauthorized', HTTP_UNAUTHORIZED);
  }

  const rows = await fetchAllDbUserRows(authUserId);
  const staffRow = rows.find((row) => canActAsOrganizer(row.role));
  if (!staffRow || !isAccountAllowedOnPlatform(rows)) {
    throw new OrgAccessError('Forbidden', HTTP_FORBIDDEN);
  }

  return toAuthenticatedUser(authUserId, staffRow);
}

async function fetchAccommodationTripId(accommodationId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_accommodations')
    .select('trip_id')
    .eq('id', accommodationId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return data.trip_id;
}

/**
 * Cookie-session tenant guard for accommodation-scoped resources. Resolves the
 * accommodation's owning trip → organization, then delegates to
 * `assertOrgMembership`. Throws `OrgAccessError` (403) when the accommodation
 * does not exist or the caller is not a member of its org.
 */
export async function assertAccommodationOwnership(
  accommodationId: string,
): Promise<AuthenticatedUser> {
  const tripId = await fetchAccommodationTripId(accommodationId);
  if (!tripId) {
    throw new OrgAccessError('Forbidden', HTTP_FORBIDDEN);
  }

  const organizationId = await fetchTripOrganizationId(tripId);
  if (!organizationId) {
    throw new OrgAccessError('Forbidden', HTTP_FORBIDDEN);
  }

  return assertOrgMembership(organizationId);
}
