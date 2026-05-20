import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface AdminMetrics {
  activeOrganizations: number;
  activeOrganizers: number;
  activePilgrims: number;
  activeReizen: number;
  activeGuides: number;
}

export async function fetchAdminMetrics(): Promise<{ data?: AdminMetrics; error?: string }> {
  const supabase = getSupabaseAdmin();

  const [organizations, organizers, pelgrims, trips, guides] = await Promise.all([
    supabase
      .from('organizations')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active'),
    supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .contains('role', ['organizer'])
      .eq('status', 'active'),
    supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .contains('role', ['pilgrim'])
      .eq('status', 'active'),
    supabase
      .from('trips')
      .select('*', { count: 'exact', head: true })
      .in('status', ['planned', 'on_trip']),
    supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .contains('role', ['guide'])
      .eq('status', 'active'),
  ]);

  const firstError = [organizations, organizers, pelgrims, trips, guides]
    .map((result) => result.error)
    .find(Boolean);

  if (firstError) {
    return { error: firstError.message };
  }

  return {
    data: {
      activeOrganizations: organizations.count || 0,
      activeOrganizers: organizers.count || 0,
      activePilgrims: pelgrims.count || 0,
      activeReizen: trips.count || 0,
      activeGuides: guides.count || 0,
    },
  };
}
