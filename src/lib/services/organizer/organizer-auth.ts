import { type SupabaseClient } from '@supabase/supabase-js';

import { type AdminActingContext, resolveActingContext } from '@/lib/auth/acting-context';
import { isPlatformLoginRow, type LoginAppRow } from '@/lib/auth/login-app';
import { isAccountAllowedOnPlatform } from '@/lib/auth/platform-access-server';
import { hasAnyRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createBearerUserClient } from '@/lib/supabase/bearer';

import { OrganizerAuthError, OrganizerForbiddenError } from './organizer-service-errors';

interface AuthenticatedOrganizer {
  userId: string;
  dbUserId: string;
  organizationId: string;
  /** Author/creator id to store on rows: `dbUserId`, or null for an admin grant (#281). */
  actorId: string | null;
  /** True when an admin acts through an org grant: organizer by construction, not by `users.role`. */
  actsViaAdminGrant?: boolean;
}

const BEARER_PREFIX_LENGTH = 'Bearer '.length;

function extractBearerToken(authHeader: string | null): string {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new OrganizerAuthError('No authorization token found');
  }
  return authHeader.substring(BEARER_PREFIX_LENGTH);
}

async function verifySupabaseUser(
  accessToken: string,
): Promise<{ userId: string; userClient: SupabaseClient }> {
  const userClient = createBearerUserClient(accessToken);
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser(accessToken);

  if (error || !user) {
    throw new OrganizerAuthError('Invalid authorization token');
  }
  return { userId: user.id, userClient };
}

interface OrganizationRow extends LoginAppRow {
  id: string;
  organization_id: string | null;
  role: string[] | null;
  status: string | null;
}

// Admins pass through an org grant only, so their role does not count here.
// Guide, pilgrim and app organizer rows are refused.
const STAFF_ROLES = ['organizer', 'marketer'];

function isActiveStaffRow(row: OrganizationRow): boolean {
  return isPlatformLoginRow(row) && row.status === 'active' && hasAnyRole(row.role, STAFF_ROLES);
}

async function fetchUserOrganization(
  authUserId: string,
  requestedOrganizationId?: string | null,
): Promise<{ dbUserId: string; organizationId: string }> {
  let query = getSupabaseAdmin()
    .from('users')
    .select('id, organization_id, role, status, login_app_id')
    .eq('auth_user_id', authUserId);
  if (requestedOrganizationId) {
    query = query.eq('organization_id', requestedOrganizationId);
  }
  const { data, error } = await query;
  const staffRow = ((data ?? []) as OrganizationRow[]).find(isActiveStaffRow);

  if (error || !staffRow?.organization_id) {
    throw new OrganizerForbiddenError('User organization not found');
  }
  return { dbUserId: staffRow.id, organizationId: staffRow.organization_id };
}

/**
 * An admin acts only as organizer of the org its grant covers (card #281);
 * asking for any other org, or having no grant, is forbidden.
 */
function authenticateAdminOrganizer(
  userId: string,
  context: AdminActingContext,
  requestedOrganizationId?: string | null,
): AuthenticatedOrganizer {
  if (context.kind !== 'admin-as-org') {
    throw new OrganizerForbiddenError('Organization grant required');
  }
  if (requestedOrganizationId && requestedOrganizationId !== context.organizationId) {
    throw new OrganizerForbiddenError('User organization not found');
  }
  return {
    userId,
    dbUserId: context.adminUserId,
    organizationId: context.organizationId,
    actorId: null,
    actsViaAdminGrant: true,
  };
}

export async function authenticateOrganizer(
  authHeader: string | null,
  requestedOrganizationId?: string | null,
): Promise<AuthenticatedOrganizer> {
  const accessToken = extractBearerToken(authHeader);
  const { userId, userClient } = await verifySupabaseUser(accessToken);
  const context = await resolveActingContext(userClient, userId);
  if (context.kind !== 'organizer') {
    return authenticateAdminOrganizer(userId, context, requestedOrganizationId);
  }
  if (!(await isAccountAllowedOnPlatform(userId))) {
    throw new OrganizerForbiddenError('Platform access denied');
  }
  const { dbUserId, organizationId } = await fetchUserOrganization(userId, requestedOrganizationId);

  return { userId, dbUserId, organizationId, actorId: dbUserId };
}
