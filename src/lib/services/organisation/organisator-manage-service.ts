import { hasAnyRole, hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// --- Custom error classes ---

export class OrganisatorNotFoundError extends Error {
  constructor(organisatorId: string) {
    super(`Organisator not found: ${organisatorId}`);
    this.name = 'OrganisatorNotFoundError';
  }
}

export class OrganisatorDeleteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganisatorDeleteError';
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
  maxOrganisatoren: number;
  reason: string;

  constructor(params: { currentCount: number; maxOrganisatoren: number; reason: string }) {
    super(params.reason);
    this.name = 'LimitReachedError';
    this.currentCount = params.currentCount;
    this.maxOrganisatoren = params.maxOrganisatoren;
    this.reason = params.reason;
  }
}

// --- Types ---

interface OrganisatorUser {
  id: string;
  email: string;
  auth_user_id: string;
  role: string[];
  organisatie_id: string | null;
}

interface CanAddResult {
  canAdd: true;
  currentCount: number;
  maxOrganisatoren: number;
}

interface AuthenticatedUser {
  role: string[];
  organisatie_id: string | null;
}

interface SubscriptionPlan {
  organisatoren: number | null;
  actieve_reizen: number | null;
}

// --- Delete organisator ---

async function fetchOrganisatorUser(organisatorId: string): Promise<OrganisatorUser> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, email, auth_user_id, role, organisatie_id')
    .eq('id', organisatorId)
    .contains('role', ['organisator'])
    .single();

  if (error || !data) {
    throw new OrganisatorNotFoundError(organisatorId);
  }
  return data as OrganisatorUser;
}

async function removeOrganisatorRole(organisatorId: string, currentRoles: string[]): Promise<void> {
  const updatedRoles = currentRoles.filter((role) => role !== 'organisator');
  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({ role: updatedRoles, updated_at: new Date().toISOString() })
    .eq('id', organisatorId);

  if (error) {
    throw new OrganisatorDeleteError('Failed to update user roles');
  }
}

async function deleteOrganisatorRecord(organisatorId: string): Promise<void> {
  const { error } = await getSupabaseAdmin().from('users').delete().eq('id', organisatorId);

  if (error) {
    throw new OrganisatorDeleteError('Failed to delete organisator record');
  }
}

export async function deleteOrganisator(organisatorId: string): Promise<string> {
  const user = await fetchOrganisatorUser(organisatorId);
  const roles = Array.isArray(user.role) ? user.role : [user.role];

  if (roles.length > 1) {
    await removeOrganisatorRole(organisatorId, roles);
    return 'Organisator role removed successfully. User still has other roles.';
  }

  await deleteOrganisatorRecord(organisatorId);
  return 'Organisator deleted successfully. Auth user cleanup handled automatically by database trigger.';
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
    .select('role, organisatie_id')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data) {
    throw new UnauthorizedError('User not found in database');
  }
  return data as AuthenticatedUser;
}

function validateOrganisatorAccess(dbUser: AuthenticatedUser, organisatieId: string): void {
  if (!hasAnyRole(dbUser.role, ['organisator', 'admin'])) {
    throw new ForbiddenError('Organisator or admin access required');
  }

  const isOrganisatorCrossOrg =
    hasRole(dbUser.role, 'organisator') && dbUser.organisatie_id !== organisatieId;

  if (isOrganisatorCrossOrg) {
    throw new ForbiddenError('Cannot check limits for other organisations');
  }
}

async function countActiveOrganisators(organisatieId: string): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from('users')
    .select('*', { count: 'exact', head: true })
    .eq('organisatie_id', organisatieId)
    .contains('role', ['organisator'])
    .eq('status', 'actief');

  if (error) {
    throw new OrganisatorDeleteError('Failed to count organisators');
  }
  return count ?? 0;
}

async function fetchSubscriptionPlan(organisatieId: string): Promise<SubscriptionPlan> {
  const noSubscriptionReason =
    'Geen actief abonnementsplan gevonden. Neem contact op met uw accountmanager.';

  const { data, error } = await getSupabaseAdmin()
    .from('organization_subscriptions')
    .select(`plan_id, status, subscription_plans!inner(organisatoren, actieve_reizen)`)
    .eq('organisatie_id', organisatieId)
    .eq('status', 'actief')
    .order('start_datum', { ascending: false })
    .limit(1);

  if (error) {
    throw new OrganisatorDeleteError('Failed to fetch subscription');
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

function checkOrganisatorLimit(currentCount: number, maxOrganisatoren: number): void {
  if (maxOrganisatoren === -1) {
    return; // Unlimited
  }

  if (currentCount >= maxOrganisatoren) {
    throw new LimitReachedError({
      currentCount,
      maxOrganisatoren,
      reason: `Het maximum aantal organisatoren (${maxOrganisatoren}) voor dit abonnement is bereikt.`,
    });
  }
}

export async function checkCanAddOrganisator(params: {
  accessToken: string;
  requestedOrganisatieId: string | null;
}): Promise<CanAddResult> {
  const authUserId = await authenticateUser(params.accessToken);
  const dbUser = await fetchDbUser(authUserId);

  const organisatieId = params.requestedOrganisatieId ?? dbUser.organisatie_id;
  if (!organisatieId) {
    throw new ForbiddenError('organisatie_id is required');
  }

  validateOrganisatorAccess(dbUser, organisatieId);

  const currentCount = await countActiveOrganisators(organisatieId);
  const plan = await fetchSubscriptionPlan(organisatieId);
  const maxOrganisatoren = plan.organisatoren ?? 0;

  checkOrganisatorLimit(currentCount, maxOrganisatoren);

  return { canAdd: true, currentCount, maxOrganisatoren };
}
