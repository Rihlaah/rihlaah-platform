import { hasAnyRole, hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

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
  actieve_reizen: number | null;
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
    throw new UnauthorizedError('No authorization token found');
  }
  return user.id;
}

async function fetchDbUser(authUserId: string): Promise<AuthenticatedUser> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('role, organization_id')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data) {
    throw new UnauthorizedError('User not found in database');
  }
  return data as AuthenticatedUser;
}

function validateOrganizerAccess(dbUser: AuthenticatedUser, organizationId: string): void {
  if (!hasAnyRole(dbUser.role, ['organizer', 'admin'])) {
    throw new ForbiddenError('Organizer or admin access required');
  }

  const isOrganizerCrossOrg =
    hasRole(dbUser.role, 'organizer') && dbUser.organization_id !== organizationId;

  if (isOrganizerCrossOrg) {
    throw new ForbiddenError('Cannot check limits for other organizations');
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
  const noSubscriptionReason =
    'Geen actief subscription_plan gevonden. Neem contact op met uw accountmanager.';

  const { data, error } = await getSupabaseAdmin()
    .from('organization_subscriptions')
    .select(`plan_id, status, subscription_plans!inner(organizers, actieve_reizen)`)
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

function checkOrganizerLimit(currentCount: number, maxOrganizers: number): void {
  if (maxOrganizers === -1) {
    return; // Unlimited
  }

  if (currentCount >= maxOrganizers) {
    throw new LimitReachedError({
      currentCount,
      maxOrganizers,
      reason: `Het maximum aantal organisatoren (${maxOrganizers}) voor dit abonnement is bereikt.`,
    });
  }
}

export async function checkCanAddOrganizer(params: {
  accessToken: string;
  requestedOrganizationId: string | null;
}): Promise<CanAddResult> {
  const authUserId = await authenticateUser(params.accessToken);
  const dbUser = await fetchDbUser(authUserId);

  const organizationId = params.requestedOrganizationId ?? dbUser.organization_id;
  if (!organizationId) {
    throw new ForbiddenError('organization_id is required');
  }

  validateOrganizerAccess(dbUser, organizationId);

  const currentCount = await countActiveOrganizers(organizationId);
  const plan = await fetchSubscriptionPlan(organizationId);
  const maxOrganizers = plan.organizers ?? 0;

  checkOrganizerLimit(currentCount, maxOrganizers);

  return { canAdd: true, currentCount, maxOrganizers };
}
