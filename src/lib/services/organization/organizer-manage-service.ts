import { resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { appMessage, serverMessage } from '@/lib/i18n/server/server-messages';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createBearerUserClient } from '@/lib/supabase/bearer';

// --- Custom error classes ---

export class OrganizerNotFoundError extends Error {
  constructor(organizerId: string) {
    super(`Organizer not found: ${organizerId}`);
    this.name = 'OrganizerNotFoundError';
  }
}

export class OrganizerDeleteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizerDeleteError';
  }
}

export const ORGANIZER_HAS_REGISTERED_DATA_MESSAGE =
  'Deze organisator kan niet worden verwijderd: er zijn betalingen of reizen op naam van deze organisator geregistreerd.';

export class OrganizerHasRegisteredDataError extends Error {
  constructor() {
    super(ORGANIZER_HAS_REGISTERED_DATA_MESSAGE);
    this.name = 'OrganizerHasRegisteredDataError';
  }
}

export class UnauthorizedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class NoSubscriptionError extends Error {
  reason: string;
  constructor(reason: string) {
    super(reason);
    this.name = 'NoSubscriptionError';
    this.reason = reason;
  }
}

export class LimitReachedError extends Error {
  currentCount: number;
  maxOrganizers: number;
  reason: string;

  constructor(params: { currentCount: number; maxOrganizers: number; reason: string }) {
    super(params.reason);
    this.name = 'LimitReachedError';
    this.currentCount = params.currentCount;
    this.maxOrganizers = params.maxOrganizers;
    this.reason = params.reason;
  }
}

// --- Types ---

interface OrganizerUser {
  id: string;
  email: string;
  auth_user_id: string;
  role: string[];
  organization_id: string | null;
}

interface CanAddResult {
  canAdd: true;
  currentCount: number;
  maxOrganizers: number;
}

interface AuthenticatedUser {
  role: string[];
  organization_id: string | null;
}

interface SubscriptionPlan {
  organizers: number | null;
  active_trips: number | null;
}

// --- Delete organizer ---

async function fetchOrganizerUser(organizerId: string): Promise<OrganizerUser> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, email, auth_user_id, role, organization_id')
    .eq('id', organizerId)
    .contains('role', ['organizer'])
    .single();

  if (error || !data) {
    throw new OrganizerNotFoundError(organizerId);
  }
  return data as OrganizerUser;
}

async function removeOrganizerRole(organizerId: string, currentRoles: string[]): Promise<void> {
  const updatedRoles = currentRoles.filter((role) => role !== 'organizer');
  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({ role: updatedRoles, updated_at: new Date().toISOString() })
    .eq('id', organizerId);

  if (error) {
    throw new OrganizerDeleteError('Failed to update user roles');
  }
}

// Tables whose created_by_auth_user_id is SET NULL when the auth user goes away.
const CREATOR_REFERENCE_TABLES = ['booking_payments', 'trips'] as const;

async function countCreatorReferences(
  table: (typeof CREATOR_REFERENCE_TABLES)[number],
  authUserId: string,
): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('created_by_auth_user_id', authUserId);

  if (error) {
    throw new OrganizerDeleteError(`Failed to check ${table} created by the organizer`);
  }
  return count ?? 0;
}

// The auth user is deleted with the users row, so references in any organisation count.
async function assertNoRegisteredData(authUserId: string | null): Promise<void> {
  if (!authUserId) {
    return;
  }
  const counts = await Promise.all(
    CREATOR_REFERENCE_TABLES.map((table) => countCreatorReferences(table, authUserId)),
  );
  if (counts.some((count) => count > 0)) {
    throw new OrganizerHasRegisteredDataError();
  }
}

async function deleteOrganizerRecord(organizerId: string): Promise<void> {
  const { error } = await getSupabaseAdmin().from('users').delete().eq('id', organizerId);

  if (error) {
    throw new OrganizerDeleteError('Failed to delete organizer record');
  }
}

export async function deleteOrganizer(organizerId: string): Promise<string> {
  const user = await fetchOrganizerUser(organizerId);
  const roles = Array.isArray(user.role) ? user.role : [user.role];

  if (roles.length > 1) {
    await removeOrganizerRole(organizerId, roles);
    return 'Organizer role removed successfully. User still has other roles.';
  }

  await assertNoRegisteredData(user.auth_user_id);
  await deleteOrganizerRecord(organizerId);
  return 'Organizer deleted successfully. Auth user cleanup handled automatically by database trigger.';
}

// --- Can-add check ---

async function authenticateUser(accessToken: string): Promise<string> {
  const {
    data: { user },
    error,
  } = await getSupabaseAdmin().auth.getUser(accessToken);

  if (error || !user) {
    throw new UnauthorizedError(await serverMessage('access.tokenMissing'));
  }
  return user.id;
}

async function fetchDbUser(
  params: { accessToken: string; requestedOrganizationId: string | null },
  authUserId: string,
): Promise<AuthenticatedUser> {
  const userClient = createBearerUserClient(params.accessToken);
  const caller = await resolveOrganizerCaller(
    userClient,
    authUserId,
    params.requestedOrganizationId,
  );

  if (!caller) {
    throw new UnauthorizedError(await serverMessage('access.userNotInDatabase'));
  }
  return { role: caller.roles, organization_id: caller.organizationId };
}

async function validateOrganizerAccess(
  dbUser: AuthenticatedUser,
  organizationId: string,
): Promise<void> {
  if (!canActAsOrganizer(dbUser.role)) {
    throw new ForbiddenError(await serverMessage('access.organizerAccessRequired'));
  }

  if (dbUser.organization_id !== organizationId) {
    throw new ForbiddenError(await serverMessage('access.checkLimitsOtherOrg'));
  }
}

async function countActiveOrganizers(organizationId: string): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from('users')
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .contains('role', ['organizer'])
    .eq('status', 'active');

  if (error) {
    throw new OrganizerDeleteError('Failed to count organizers');
  }
  return count ?? 0;
}

async function fetchSubscriptionPlan(organizationId: string): Promise<SubscriptionPlan> {
  const noSubscriptionReason = await appMessage('trips.list.noSubscription');

  const { data, error } = await getSupabaseAdmin()
    .from('organization_subscriptions')
    .select(`plan_id, status, subscription_plans!inner(organizers, active_trips)`)
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .order('start_date', { ascending: false })
    .limit(1);

  if (error) {
    throw new OrganizerDeleteError('Failed to fetch subscription');
  }

  if (!data || data.length === 0) {
    throw new NoSubscriptionError(noSubscriptionReason);
  }

  return extractPlanFromSubscription(data[0], noSubscriptionReason);
}

function extractPlanFromSubscription(
  subscription: Record<string, unknown>,
  noSubscriptionReason: string,
): SubscriptionPlan {
  const plans = subscription.subscription_plans;

  if (Array.isArray(plans)) {
    if (plans.length === 0) {
      throw new NoSubscriptionError(noSubscriptionReason);
    }
    return plans[0] as SubscriptionPlan;
  }

  if (plans && typeof plans === 'object') {
    return plans as SubscriptionPlan;
  }

  throw new NoSubscriptionError(noSubscriptionReason);
}

async function checkOrganizerLimit(currentCount: number, maxOrganizers: number): Promise<void> {
  if (maxOrganizers === -1) {
    return; // Unlimited
  }

  if (currentCount >= maxOrganizers) {
    throw new LimitReachedError({
      currentCount,
      maxOrganizers,
      reason: await serverMessage('organizers.limitReached', { max: maxOrganizers }),
    });
  }
}

/** Throws `LimitReachedError`/`NoSubscriptionError` when the plan has no room for another organizer. */
export async function assertOrganizerLimitNotReached(organizationId: string): Promise<void> {
  const currentCount = await countActiveOrganizers(organizationId);
  const plan = await fetchSubscriptionPlan(organizationId);
  await checkOrganizerLimit(currentCount, plan.organizers ?? 0);
}

export async function checkCanAddOrganizer(params: {
  accessToken: string;
  requestedOrganizationId: string | null;
}): Promise<CanAddResult> {
  const authUserId = await authenticateUser(params.accessToken);
  const dbUser = await fetchDbUser(params, authUserId);

  const organizationId = params.requestedOrganizationId ?? dbUser.organization_id;
  if (!organizationId) {
    throw new ForbiddenError(await serverMessage('access.organizationIdRequired'));
  }

  await validateOrganizerAccess(dbUser, organizationId);

  const currentCount = await countActiveOrganizers(organizationId);
  const plan = await fetchSubscriptionPlan(organizationId);
  const maxOrganizers = plan.organizers ?? 0;

  await checkOrganizerLimit(currentCount, maxOrganizers);

  return { canAdd: true, currentCount, maxOrganizers };
}
