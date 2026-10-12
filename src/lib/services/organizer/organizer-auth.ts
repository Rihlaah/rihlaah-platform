// eslint-disable-next-line no-restricted-imports -- needed for token-based auth verification (no cookie-based alternative)
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { type ActingContext, resolveActingContext } from '@/lib/auth/acting-context';
import { isAccountAllowedOnPlatform } from '@/lib/auth/platform-access-server';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { OrganizerAuthError, OrganizerForbiddenError } from './organizer-service-errors';

interface AuthenticatedOrganizer {
  userId: string;
  dbUserId: string;
  organizationId: string;
}

const BEARER_PREFIX_LENGTH = 'Bearer '.length;

function extractBearerToken(authHeader: string | null): string {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new OrganizerAuthError('No authorization token found');
  }
  return authHeader.substring(BEARER_PREFIX_LENGTH);
}

/** Anon-key client that sends the caller's token, so RPCs run as the caller. */
function createBearerUserClient(accessToken: string): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${accessToken}` } } },
  );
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

async function fetchUserOrganization(
  authUserId: string,
  requestedOrganizationId?: string | null,
): Promise<{ dbUserId: string; organizationId: string }> {
  let query = getSupabaseAdmin()
    .from('users')
    .select('id, organization_id')
    .eq('auth_user_id', authUserId);
  if (requestedOrganizationId) {
    query = query.eq('organization_id', requestedOrganizationId);
  }
  const { data, error } = await query.limit(1).maybeSingle();

  if (error || !data || !data.organization_id) {
    throw new OrganizerForbiddenError('User organization not found');
  }
  return { dbUserId: data.id, organizationId: data.organization_id };
}

/**
 * An admin acts only as organizer of the org its grant covers (card #281);
 * asking for any other org, or having no grant, is forbidden.
 */
function authenticateAdminOrganizer(
  userId: string,
  context: Exclude<ActingContext, { kind: 'organizer' }>,
  requestedOrganizationId?: string | null,
): AuthenticatedOrganizer {
  if (context.kind !== 'admin-as-org') {
    throw new OrganizerForbiddenError('Organization grant required');
  }
  if (requestedOrganizationId && requestedOrganizationId !== context.organizationId) {
    throw new OrganizerForbiddenError('User organization not found');
  }
  return { userId, dbUserId: context.adminUserId, organizationId: context.organizationId };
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

  return { userId, dbUserId, organizationId };
}
