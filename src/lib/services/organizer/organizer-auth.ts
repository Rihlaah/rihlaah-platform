// eslint-disable-next-line no-restricted-imports -- needed for token-based auth verification (no cookie-based alternative)
import { createClient } from '@supabase/supabase-js';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { OrganizerAuthError, OrganizerForbiddenError } from './organizer-service-errors';

interface AuthenticatedOrganizer {
  userId: string;
  dbUserId: string;
  organisationId: string;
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

async function fetchUserOrganisation(
  authUserId: string,
): Promise<{ dbUserId: string; organisationId: string }> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, organisatie_id')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data || !data.organisatie_id) {
    throw new OrganizerForbiddenError('User organisation not found');
  }
  return { dbUserId: data.id, organisationId: data.organisatie_id };
}

export async function authenticateOrganizer(
  authHeader: string | null,
): Promise<AuthenticatedOrganizer> {
  const accessToken = extractBearerToken(authHeader);
  const userId = await verifySupabaseUser(accessToken);
  const { dbUserId, organisationId } = await fetchUserOrganisation(userId);

  return { userId, dbUserId, organisationId };
}
