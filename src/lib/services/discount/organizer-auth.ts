import { hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface AuthorizedOrganizer {
  organisatieId: string | null;
  role: string[] | null;
}

export async function getAuthenticatedOrganizer(): Promise<AuthorizedOrganizer | null> {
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
    .select('organisatie_id, role')
    .eq('auth_user_id', authUser.id)
    .single();

  if (!dbUser || !hasRole(dbUser.role, 'organisator')) {
    return null;
  }

  return {
    organisatieId: dbUser.organisatie_id,
    role: dbUser.role,
  };
}

export function canAccessOrganisation(
  organizer: AuthorizedOrganizer,
  organisatieId: string,
): boolean {
  if (hasRole(organizer.role, 'admin')) {
    return true;
  }
  return organizer.organisatieId === organisatieId;
}
