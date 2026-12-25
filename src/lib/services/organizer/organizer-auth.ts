import { type SupabaseClient } from '@supabase/supabase-js';

import { type AdminActingContext, resolveActingContext } from '@/lib/auth/acting-context';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { isAccountAllowedOnPlatform } from '@/lib/auth/platform-access-server';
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

interface OrganizationRow {
  id: string;
  organization_id: string | null;
  role: string[] | null;
  status: string | null;
}

interface OrganizerRow {
  dbUserId: string;
  organizationId: string;
}

interface OrganizerAuthOptions {
  /** Refuse, instead of taking one, when the login organizes several companies and none is requested. */
  refuseAmbiguousOrganization?: boolean;
}

/**
 * Only an active organizer row counts (card #818): a marketer sees nothing but
 * the analytics page, and guides and pilgrims do not work on the platform.
 */
function toOrganizerRow(row: OrganizationRow): OrganizerRow[] {
  if (!row.organization_id || row.status !== 'active' || !canActAsOrganizer(row.role)) {
    return [];
  }
  return [{ dbUserId: row.id, organizationId: row.organization_id }];
}

async function fetchOrganizerRows(
  authUserId: string,
  requestedOrganizationId?: string | null,
): Promise<OrganizerRow[]> {
  let query = getSupabaseAdmin()
    .from('users')
    .select('id, organization_id, role, status')
    .eq('auth_user_id', authUserId);
  if (requestedOrganizationId) {
    query = query.eq('organization_id', requestedOrganizationId);
  }
  const { data, error } = await query;
  return error ? [] : ((data ?? []) as OrganizationRow[]).flatMap(toOrganizerRow);
}

async function resolveOrganizerRow(
  authUserId: string,
  requestedOrganizationId?: string | null,
  options: OrganizerAuthOptions = {},
): Promise<OrganizerRow> {
  const [organizerRow, ...otherRows] = await fetchOrganizerRows(
    authUserId,
    requestedOrganizationId,
  );
  if (!organizerRow) {
    throw new OrganizerForbiddenError('User organization not found');
  }
  if (options.refuseAmbiguousOrganization && otherRows.length > 0) {
    throw new OrganizerForbiddenError('Organization required');
  }
  return organizerRow;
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
  options?: OrganizerAuthOptions,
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
  const { dbUserId, organizationId } = await resolveOrganizerRow(
    userId,
    requestedOrganizationId,
    options,
  );

  return { userId, dbUserId, organizationId, actorId: dbUserId };
}
