import { hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

export async function fetchAdminUsersList(): Promise<{ data?: unknown[]; error?: string }> {
  const supabase = getSupabaseAdmin();

  const { data: users, error: usersError } = await supabase
    .from('users')
    .select('*, organization:organizations(id, company_name)')
    .order('created_at', { ascending: false });

  if (usersError) {
    return { error: usersError.message };
  }

  const validGuideIds = await fetchValidGuideIds(supabase);
  const enrichedUsers = await enrichUsersWithCreators(supabase, users || [], validGuideIds);

  return { data: enrichedUsers.filter(Boolean) };
}

async function fetchValidGuideIds(
  supabase: ReturnType<typeof getSupabaseAdmin>,
): Promise<Set<string>> {
  const { data: guides } = await supabase.from('guides').select('auth_user_id');

  return new Set(
    (guides || [])
      .map((guide) => guide.auth_user_id)
      .filter((id): id is string => id !== null && id !== undefined),
  );
}

function shouldFilterOutGuide(
  user: { role: string[]; auth_user_id: string | null },
  validGuideIds: Set<string>,
): boolean {
  if (!hasRole(user.role, 'guide') || !user.auth_user_id) {
    return false;
  }
  return !validGuideIds.has(user.auth_user_id);
}

async function enrichUsersWithCreators(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  users: Record<string, unknown>[],
  validGuideIds: Set<string>,
): Promise<(Record<string, unknown> | null)[]> {
  return Promise.all(users.map((user) => enrichSingleUser(supabase, user, validGuideIds)));
}

async function enrichSingleUser(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  user: Record<string, unknown>,
  validGuideIds: Set<string>,
): Promise<Record<string, unknown> | null> {
  if (
    shouldFilterOutGuide(user as { role: string[]; auth_user_id: string | null }, validGuideIds)
  ) {
    return null;
  }

  if (!user.created_by) {
    return { ...user, created_by_user: null };
  }

  return fetchCreatorAndAttach(supabase, user);
}

async function fetchCreatorAndAttach(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  user: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { data: creator } = await supabase
    .from('users')
    .select('id, first_name, last_name, role')
    .eq('id', user.created_by)
    .maybeSingle();

  return { ...user, created_by_user: creator || null };
}
