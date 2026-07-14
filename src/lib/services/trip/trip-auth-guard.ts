// eslint-disable-next-line no-restricted-imports -- anon client needed to verify bearer tokens
import { createClient } from '@supabase/supabase-js';

import { hasAnyRole, hasRole } from '@/lib/helpers/role-utils';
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

export async function guardOrganizerOrAdmin(authHeader: string | null): Promise<AuthGuardResult> {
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

  if (!hasAnyRole(dbUser.role, ['organizer', 'admin'])) {
    return {
      user: null,
      error: 'Unauthorized - Organizer or admin access required',
      status: 403,
    };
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

async function fetchAnyDbUserRow(authUserId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, organization_id')
    .eq('auth_user_id', authUserId)
    .maybeSingle();
  if (error || !data) {
    return null;
  }
  return data;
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

export async function assertTripOwnership(tripId: string): Promise<AuthenticatedUser> {
  const authUserId = await fetchAuthUserId();
  if (!authUserId) {
    throw new TripNotFoundOrForbidden();
  }

  const tripOrganizationId = await fetchTripOrganizationId(tripId);
  if (!tripOrganizationId) {
    throw new TripNotFoundOrForbidden();
  }

  const orgScopedDbUser = await fetchDbUserForOrganization(authUserId, tripOrganizationId);
  if (orgScopedDbUser && hasAnyRole(orgScopedDbUser.role, ['organizer', 'admin'])) {
    return toAuthenticatedUser(authUserId, orgScopedDbUser);
  }

  const anyDbUser = await fetchAnyDbUserRow(authUserId);
  if (anyDbUser && hasRole(anyDbUser.role, 'admin')) {
    return toAuthenticatedUser(authUserId, anyDbUser);
  }

  throw new TripNotFoundOrForbidden();
}
