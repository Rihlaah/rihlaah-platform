import { type AdminActingContext, resolveActingContext } from '@/lib/auth/acting-context';
import { isPlatformLoginRow } from '@/lib/auth/login-app';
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

  const context = await resolveActingContext(supabase, authUser.id);
  if (context.kind !== 'organizer') {
    return authorizeAdminOrganizer(context, organizationId);
  }
  return authorizeDbOrganizer(authUser.id, organizationId);
}

/** An admin is the organizer only of the org its grant covers (card #281). */
function authorizeAdminOrganizer(
  context: AdminActingContext,
  organizationId: string,
): AuthorizedOrganizer | null {
  if (context.kind !== 'admin-as-org' || context.organizationId !== organizationId) {
    return null;
  }
  return { organizationId: context.organizationId, role: ['organizer'] };
}

async function authorizeDbOrganizer(
  authUserId: string,
  organizationId: string,
): Promise<AuthorizedOrganizer | null> {
  const { data: dbUser } = await getSupabaseAdmin()
    .from('users')
    .select('organization_id, role, login_app_id')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (!dbUser || !isPlatformLoginRow(dbUser) || !canActAsOrganizer(dbUser.role)) {
    return null;
  }

  if (!(await isAccountAllowedOnPlatform(authUserId))) {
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
