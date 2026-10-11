import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { isAccountAllowedOnPlatform } from '@/lib/auth/platform-access-server';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface AuthorizedOrganizer {
  organizationId: string | null;
  role: string[] | null;
}

export async function getAuthenticatedOrganizer(
  organizationId: string,
): Promise<AuthorizedOrganizer | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (error || !authUser) {
    return null;
  }

  const { data: dbUser } = await getSupabaseAdmin()
    .from('users')
    .select('organization_id, role')
    .eq('auth_user_id', authUser.id)
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (!dbUser || !canActAsOrganizer(dbUser.role)) {
    return null;
  }

  if (!(await isAccountAllowedOnPlatform(authUser.id))) {
    return null;
  }

  return {
    organizationId: dbUser.organization_id,
    role: dbUser.role,
  };
}

export function canAccessOrganization(
  organizer: AuthorizedOrganizer,
  organizationId: string,
): boolean {
  return organizer.organizationId === organizationId;
}
