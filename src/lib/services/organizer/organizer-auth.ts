// eslint-disable-next-line no-restricted-imports -- needed for token-based auth verification (no cookie-based alternative)
import { createClient } from '@supabase/supabase-js';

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

async function verifySupabaseUser(accessToken: string): Promise<string> {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(accessToken);

  if (error || !user) {
    throw new OrganizerAuthError('Invalid authorization token');
  }
  return user.id;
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

export async function authenticateOrganizer(
  authHeader: string | null,
  requestedOrganizationId?: string | null,
): Promise<AuthenticatedOrganizer> {
  const accessToken = extractBearerToken(authHeader);
  const userId = await verifySupabaseUser(accessToken);
  if (!(await isAccountAllowedOnPlatform(userId))) {
    throw new OrganizerForbiddenError('Platform access denied');
  }
  const { dbUserId, organizationId } = await fetchUserOrganization(userId, requestedOrganizationId);

  return { userId, dbUserId, organizationId };
}
