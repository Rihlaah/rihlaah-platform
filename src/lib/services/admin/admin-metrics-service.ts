import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface AdminMetrics {
  activeOrganisaties: number;
  activeOrganisatoren: number;
  activePelgrims: number;
  activeReizen: number;
  activeBegeleiders: number;
}

export async function fetchAdminMetrics(): Promise<{ data?: AdminMetrics; error?: string }> {
  const supabase = getSupabaseAdmin();

  const [organisaties, organisatoren, pelgrims, trips, guides] = await Promise.all([
    supabase
      .from('organisaties')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'actief'),
    supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .contains('role', ['organisator'])
      .eq('status', 'actief'),
    supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .contains('role', ['pilgrim'])
      .eq('status', 'actief'),
    supabase
      .from('trips')
      .select('*', { count: 'exact', head: true })
      .in('status', ['gepland', 'op_reis']),
    supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .contains('role', ['guide'])
      .eq('status', 'actief'),
  ]);

  const firstError = [organisaties, organisatoren, pelgrims, trips, guides]
    .map((result) => result.error)
    .find(Boolean);

  if (firstError) {
    return { error: firstError.message };
  }

  return {
    data: {
      activeOrganisaties: organisaties.count || 0,
      activeOrganisatoren: organisatoren.count || 0,
      activePelgrims: pelgrims.count || 0,
      activeReizen: trips.count || 0,
      activeBegeleiders: guides.count || 0,
    },
  };
}
