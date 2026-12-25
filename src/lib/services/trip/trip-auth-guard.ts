import { type SupabaseClient } from '@supabase/supabase-js';

import {
  type ActingUser,
  actingUserFor,
  type AdminActingContext,
  resolveActingContext,
} from '@/lib/auth/acting-context';
import { isPlatformLoginRow } from '@/lib/auth/login-app';
import { isActiveOrganizerRow, type OrganizerRowFacts } from '@/lib/auth/organizer-row';
import { resolvePlatformAccess } from '@/lib/auth/platform-access';
import { isAccountAllowedOnPlatform } from '@/lib/auth/platform-access-server';
import { hasRole } from '@/lib/helpers/role-utils';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createBearerUserClient } from '@/lib/supabase/bearer';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface AuthenticatedUser {
  authUserId: string;
  dbUserId: string;
  role: string[];
  organizationId: string;
  /**
   * The id to store as author/creator (`created_by`, `user_id`, ...). Equals
   * `dbUserId` for a real organizer row; null for an admin acting through an
   * org grant (card #281), whose users.id must never land on org data.
   */
  actorId: string | null;
  /** True when an admin acts as an organizer through an org grant (card #281). */
  actingAsAdmin?: boolean;
}

export interface AuthGuardResult {
  user: AuthenticatedUser | null;
  error: string | null;
  status: number;
}

/** A verified caller plus a Supabase client acting with the caller's session. */
interface CallerSession {
  authUserId: string;
  userClient: SupabaseClient;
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

async function verifyBearerToken(token: string): Promise<CallerSession | null> {
  const userClient = createBearerUserClient(token);
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser(token);
  if (error || !user) {
    return null;
  }
  return { authUserId: user.id, userClient };
}

async function refusal(messageKey: string, status: number): Promise<AuthGuardResult> {
  return { user: null, error: await serverMessage(messageKey), status };
}

/**
 * Bearer-token organizer guard. `organizationId` is the organisation the
 * request acts in: a multi-org account (one `users` row per org) is resolved
 * to its row in that org (UC-PLAT-004). Without a matching row the caller's
 * first organizer row is returned, so the caller's own org check still
 * refuses a foreign org with 403.
 */
export async function guardOrganizer(
  authHeader: string | null,
  organizationId?: string,
): Promise<AuthGuardResult> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    return refusal('access.noToken', HTTP_UNAUTHORIZED);
  }

  const session = await verifyBearerToken(token);
  if (!session) {
    return refusal('access.unauthorized', HTTP_UNAUTHORIZED);
  }

  const context = await resolveActingContext(session.userClient, session.authUserId);
  if (context.kind !== 'organizer') {
    return guardAdminOrganizer(session.authUserId, context);
  }
  return guardDbOrganizer(session.authUserId, organizationId);
}

/** An admin passes only with a grant, as an organizer of the granted org. */
async function guardAdminOrganizer(
  authUserId: string,
  context: AdminActingContext,
): Promise<AuthGuardResult> {
  if (context.kind !== 'admin-as-org') {
    return refusal('access.organizerRequired', HTTP_FORBIDDEN);
  }
  const user = toActingAuthenticatedUser(authUserId, actingUserFor(context));
  return { user, error: null, status: 200 };
}

async function guardDbOrganizer(
  authUserId: string,
  organizationId?: string,
): Promise<AuthGuardResult> {
  const rows = await fetchAllDbUserRows(authUserId);
  if (rows.length === 0) {
    return refusal('access.userNotFound', HTTP_UNAUTHORIZED);
  }

  const dbUser = pickOrganizerRow(rows, organizationId);
  const hasPlatformAccess = await isAccountAllowedOnPlatform(authUserId);
  if (!dbUser || !hasPlatformAccess) {
    return refusal('access.organizerRequired', HTTP_FORBIDDEN);
  }

  return { user: toAuthenticatedUser(authUserId, dbUser), error: null, status: 200 };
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

async function fetchCookieSession(): Promise<CallerSession | null> {
  const userClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await userClient.auth.getUser();
  return user ? { authUserId: user.id, userClient } : null;
}

/** The login's active organizer row in `organizationId`, or null. */
async function fetchOrganizerRowIn(authUserId: string, organizationId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, organization_id, status, login_app_id')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  return !error && data && isActiveOrganizerRow(data) ? data : null;
}

interface DbUserRow extends OrganizerRowFacts {
  id: string;
  role: string[];
  organization_id: string;
}

async function fetchAllDbUserRows(authUserId: string): Promise<DbUserRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, organization_id, status, login_app_id')
    .eq('auth_user_id', authUserId);
  if (error || !data) {
    return [];
  }
  return data.filter(isPlatformLoginRow);
}

// Prefer the organizer row of the organisation the request acts in; fall back
// to the first organizer row so callers keep their own cross-org refusal.
function pickOrganizerRow(rows: DbUserRow[], organizationId?: string): DbUserRow | undefined {
  const organizerRows = rows.filter(isActiveOrganizerRow);
  const requestedRow = organizerRows.find((row) => row.organization_id === organizationId);
  return requestedRow ?? organizerRows[0];
}

// The platform access policy looks at every role the account holds, across
// all of its organization rows.
function rowsPassPlatformAccess(rows: DbUserRow[]): boolean {
  const accountRoles = rows.flatMap((row) => row.role ?? []);
  return resolvePlatformAccess(accountRoles).allowed;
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
    actorId: dbUser.id,
  };
}

function toActingAuthenticatedUser(authUserId: string, actingUser: ActingUser): AuthenticatedUser {
  return {
    ...toAuthenticatedUser(authUserId, actingUser),
    actorId: actingUser.actorId,
    actingAsAdmin: true,
  };
}

/**
 * Resolve the cookie-session caller's membership in `organizationId`.
 * Returns the authenticated user when they are an organizer in that org and
 * the account passes the platform access policy, or when they are an admin
 * whose org grant covers exactly that org (card #281). Returns null otherwise.
 */
async function resolveOrgMember(
  session: CallerSession,
  organizationId: string,
): Promise<AuthenticatedUser | null> {
  const context = await resolveActingContext(session.userClient, session.authUserId);
  if (context.kind !== 'organizer') {
    return resolveAdminOrgMember(session.authUserId, context, organizationId);
  }
  return resolveDbOrgMember(session.authUserId, organizationId);
}

function resolveAdminOrgMember(
  authUserId: string,
  context: AdminActingContext,
  organizationId: string,
): AuthenticatedUser | null {
  if (context.kind !== 'admin-as-org' || context.organizationId !== organizationId) {
    return null;
  }
  return toActingAuthenticatedUser(authUserId, actingUserFor(context));
}

async function resolveDbOrgMember(
  authUserId: string,
  organizationId: string,
): Promise<AuthenticatedUser | null> {
  if (!(await isAccountAllowedOnPlatform(authUserId))) {
    return null;
  }

  const organizerRow = await fetchOrganizerRowIn(authUserId, organizationId);
  return organizerRow ? toAuthenticatedUser(authUserId, organizerRow) : null;
}

export async function assertTripOwnership(tripId: string): Promise<AuthenticatedUser> {
  const session = await fetchCookieSession();
  if (!session) {
    throw new TripNotFoundOrForbidden();
  }

  const tripOrganizationId = await fetchTripOrganizationId(tripId);
  if (!tripOrganizationId) {
    throw new TripNotFoundOrForbidden();
  }

  const member = await resolveOrgMember(session, tripOrganizationId);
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
 * be an organizer in `organizationId`; an account holding `admin` passes only
 * through an org grant for exactly that org (card #281). Throws `OrgAccessError` (401 when there is no session, 403 when the
 * caller is not a member) so the handler never leaks why access was denied.
 *
 * Use this in `[id]`/`[documentId]`/`[noteId]` handlers that currently trust the
 * raw path id against the service-role client: resolve the resource's
 * `organization_id`, then `await assertOrgMembership(orgId)` before mutating.
 */
export async function assertOrgMembership(organizationId: string): Promise<AuthenticatedUser> {
  const session = await fetchCookieSession();
  if (!session) {
    throw new OrgAccessError(await serverMessage('access.unauthorized'), HTTP_UNAUTHORIZED);
  }

  const member = await resolveOrgMember(session, organizationId);
  if (member) {
    return member;
  }

  throw new OrgAccessError(await serverMessage('access.forbidden'), HTTP_FORBIDDEN);
}

/**
 * Cookie-session staff guard for routes that are not scoped to one resource
 * (e.g. creating an auth user, uploading a shared attachment). Requires the
 * caller to be an organizer in at least one org — a pilgrim-only session and
 * an admin without an org grant are rejected. Returns one of the caller's
 * organizer user rows, or the organizer an admin acts as through its grant.
 * Throws `OrgAccessError` (401 no session / 403 not staff).
 */
export async function assertOrganizerSession(): Promise<AuthenticatedUser> {
  const session = await fetchCookieSession();
  if (!session) {
    throw new OrgAccessError(await serverMessage('access.unauthorized'), HTTP_UNAUTHORIZED);
  }

  const context = await resolveActingContext(session.userClient, session.authUserId);
  if (context.kind === 'admin-as-org') {
    return toActingAuthenticatedUser(session.authUserId, actingUserFor(context));
  }
  if (context.kind === 'admin-no-grant') {
    throw new OrgAccessError(await serverMessage('access.forbidden'), HTTP_FORBIDDEN);
  }
  return resolveDbOrganizerSession(session.authUserId);
}

async function resolveDbOrganizerSession(authUserId: string): Promise<AuthenticatedUser> {
  const rows = await fetchAllDbUserRows(authUserId);
  const staffRow = rows.find(isActiveOrganizerRow);
  if (!staffRow || !rowsPassPlatformAccess(rows)) {
    throw new OrgAccessError(await serverMessage('access.forbidden'), HTTP_FORBIDDEN);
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

function accommodationBelongsToTrip(
  tripId: string | null,
  expectedTripId?: string,
): tripId is string {
  return tripId !== null && (expectedTripId === undefined || tripId === expectedTripId);
}

/**
 * Cookie-session tenant guard for accommodation-scoped resources. Resolves the
 * accommodation's owning trip → organization, then delegates to
 * `assertOrgMembership`. Throws `OrgAccessError` (403) when the accommodation
 * does not exist or the caller is not a member of its org.
 *
 * Pass `expectedTripId` when the caller also took a trip id from the client
 * (card #283): the accommodation must belong to that trip, else 403, so a
 * member of one org cannot pair its own accommodation with another org's trip.
 */
export async function assertAccommodationOwnership(
  accommodationId: string,
  expectedTripId?: string,
): Promise<AuthenticatedUser> {
  const tripId = await fetchAccommodationTripId(accommodationId);
  if (!accommodationBelongsToTrip(tripId, expectedTripId)) {
    throw new OrgAccessError(await serverMessage('access.forbidden'), HTTP_FORBIDDEN);
  }

  const organizationId = await fetchTripOrganizationId(tripId);
  if (!organizationId) {
    throw new OrgAccessError(await serverMessage('access.forbidden'), HTTP_FORBIDDEN);
  }

  return assertOrgMembership(organizationId);
}
