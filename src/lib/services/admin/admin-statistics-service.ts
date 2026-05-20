import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface DateRange {
  startDate: string;
  endDate: string;
}

interface AdminStatisticsResponse {
  kpis: KpiData;
  organizations: OrganizationActivity;
  top_organizations: TopOrganization[];
  timeline: TimelineEntry[];
  payment_status: PaymentStatusCounts;
  payment_providers: PaymentProvider[];
}

interface KpiData {
  total_revenue: number;
  rooms_revenue: number;
  extras_revenue: number;
  total_bookings: number;
  active_pilgrims: number;
  active_organizations: number;
  cancellation_rate: number;
}

interface OrganizationActivity {
  active_count: number;
  active_list: { name: string; last_login: string }[];
  inactive_list: { name: string; lastLogin: string | null }[];
}

interface TopOrganization {
  name: string;
  revenue: number;
  bookings: number;
}

interface TimelineEntry {
  date: string;
  revenue: number;
  bookings: number;
  pilgrims: number;
}

interface PaymentStatusCounts {
  paid: number;
  deposit_paid: number;
  unpaid: number;
}

interface PaymentProvider {
  provider: string;
  count: number;
}

export async function fetchAdminStatistics(
  range: DateRange,
): Promise<{ data?: AdminStatisticsResponse; error?: string }> {
  const supabase = getSupabaseAdmin();

  const coreStats = await fetchCoreStats(supabase, range);
  if ('error' in coreStats) {
    return { error: coreStats.error };
  }

  const bookings = await fetchConfirmedBookings(supabase, range);
  const [orgActivity, activePilgrims, topOrgs, cancellationRate] = await Promise.all([
    fetchOrganizationActivity(supabase),
    fetchActivePilgrimsCount(supabase),
    fetchTopOrganizations(supabase, range),
    fetchCancellationRate(supabase, range),
  ]);

  return {
    data: {
      kpis: {
        ...coreStats,
        active_pilgrims: activePilgrims,
        active_organizations: orgActivity.activeCount,
        cancellation_rate: cancellationRate,
      },
      organizations: {
        active_count: orgActivity.activeCount,
        active_list: orgActivity.activeList,
        inactive_list: orgActivity.inactiveList,
      },
      top_organizations: topOrgs,
      timeline: buildTimeline(bookings),
      payment_status: buildPaymentStatus(bookings),
      payment_providers: buildPaymentProviders(bookings),
    },
  };
}

async function fetchCoreStats(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  range: DateRange,
): Promise<
  | { total_revenue: number; rooms_revenue: number; extras_revenue: number; total_bookings: number }
  | { error: string }
> {
  const { data, error } = await supabase.rpc('rpc_get_admin_stats', {
    p_start_date: range.startDate,
    p_end_date: range.endDate,
  });

  if (error) {
    return { error: error.message };
  }

  return {
    total_revenue: Number(data?.total_revenue || 0),
    rooms_revenue: Number(data?.rooms_revenue || 0),
    extras_revenue: Number(data?.extras_revenue || 0),
    total_bookings: data?.total_bookings || 0,
  };
}

interface BookingRecord {
  payment_status: string;
  payment_provider: string | null;
  booking_status: string;
  created_at: string;
  total_amount: number;
  pilgrims_count: number;
}

async function fetchConfirmedBookings(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  range: DateRange,
): Promise<BookingRecord[]> {
  const { data } = await supabase
    .from('bookings')
    .select(
      'payment_status, payment_provider, booking_status, created_at, total_amount, pilgrims_count',
    )
    .not('organization_id', 'is', null)
    .eq('booking_status', 'confirmed')
    .gte('created_at', range.startDate)
    .lte('created_at', range.endDate);

  return (data || []) as BookingRecord[];
}

const ACTIVE_WINDOW_DAYS = 5;

async function fetchOrganizationActivity(supabase: ReturnType<typeof getSupabaseAdmin>): Promise<{
  activeCount: number;
  activeList: { name: string; last_login: string }[];
  inactiveList: { name: string; lastLogin: string | null }[];
}> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - ACTIVE_WINDOW_DAYS);
  cutoff.setHours(0, 0, 0, 0);
  const cutoffISO = cutoff.toISOString();

  const [organizers, guides, allOrgs] = await Promise.all([
    fetchActiveUsersByRole(supabase, 'organizer', cutoffISO),
    fetchActiveUsersByRole(supabase, 'guide', cutoffISO),
    supabase.from('organizations').select('id, company_name'),
  ]);

  const activeUsers = [...organizers, ...guides];
  const orgActivityMap = buildOrgActivityMap(activeUsers);
  const activeOrgIds = new Set(activeUsers.map((user) => user.organization_id).filter(Boolean));

  const inactiveList = await buildInactiveList(supabase, allOrgs.data || [], activeOrgIds);

  return {
    activeCount: orgActivityMap.size,
    activeList: Array.from(orgActivityMap.values()).map((org) => ({
      name: org.name,
      last_login: org.lastLogin,
    })),
    inactiveList,
  };
}

interface ActiveUser {
  organization_id: string;
  last_login: string;
  organizations: { id: string; company_name: string };
}

async function fetchActiveUsersByRole(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  role: string,
  cutoffISO: string,
): Promise<ActiveUser[]> {
  const { data } = await supabase
    .from('users')
    .select('organization_id, last_login, organizations!inner(id, company_name)')
    .contains('role', [role])
    .not('organization_id', 'is', null)
    .gte('last_login', cutoffISO);

  return (data || []) as unknown as ActiveUser[];
}

function buildOrgActivityMap(
  activeUsers: ActiveUser[],
): Map<string, { name: string; lastLogin: string }> {
  const map = new Map<string, { name: string; lastLogin: string }>();

  for (const user of activeUsers) {
    if (!user.organization_id || !user.organizations) {
      continue;
    }

    const existing = map.get(user.organization_id);
    const isNewer = !existing || new Date(user.last_login) > new Date(existing.lastLogin);

    if (isNewer) {
      map.set(user.organization_id, {
        name: user.organizations.company_name,
        lastLogin: user.last_login,
      });
    }
  }

  return map;
}

async function buildInactiveList(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  allOrgs: { id: string; company_name: string }[],
  activeOrgIds: Set<string>,
): Promise<{ name: string; lastLogin: string | null }[]> {
  const inactiveOrgs = allOrgs.filter((org) => !activeOrgIds.has(org.id));

  return Promise.all(
    inactiveOrgs.map(async (org) => ({
      name: org.company_name,
      lastLogin: await fetchLastOrgLogin(supabase, org.id),
    })),
  );
}

async function fetchLastOrgLogin(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  orgId: string,
): Promise<string | null> {
  const [orgLogin, guideLogin] = await Promise.all([
    fetchLastLoginByRole(supabase, orgId, 'organizer'),
    fetchLastLoginByRole(supabase, orgId, 'guide'),
  ]);

  return pickLatestLogin(orgLogin, guideLogin);
}

async function fetchLastLoginByRole(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  orgId: string,
  role: string,
): Promise<string | null> {
  const { data } = await supabase
    .from('users')
    .select('last_login')
    .eq('organization_id', orgId)
    .contains('role', [role])
    .order('last_login', { ascending: false })
    .limit(1)
    .maybeSingle();

  return data?.last_login || null;
}

function pickLatestLogin(loginA: string | null, loginB: string | null): string | null {
  if (!loginA) {
    return loginB;
  }
  if (!loginB) {
    return loginA;
  }
  return new Date(loginA) > new Date(loginB) ? loginA : loginB;
}

async function fetchActivePilgrimsCount(
  supabase: ReturnType<typeof getSupabaseAdmin>,
): Promise<number> {
  const { data: activeTrips } = await supabase
    .from('trips')
    .select('id')
    .in('status', ['planned', 'on_trip']);

  if (!activeTrips || activeTrips.length === 0) {
    return 0;
  }

  const { count } = await supabase
    .from('trip_pilgrims')
    .select('*', { count: 'exact', head: true })
    .in(
      'trip_id',
      activeTrips.map((trip) => trip.id),
    );

  return count || 0;
}

async function fetchTopOrganizations(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  range: DateRange,
): Promise<TopOrganization[]> {
  const { data } = await supabase
    .from('bookings')
    .select('organization_id, total_amount, organizations!inner(company_name)')
    .eq('booking_status', 'confirmed')
    .not('organization_id', 'is', null)
    .gte('created_at', range.startDate)
    .lte('created_at', range.endDate);

  return aggregateTopOrganizations(data || []);
}

const TOP_ORGANISATIONS_LIMIT = 5;

function aggregateTopOrganizations(bookings: Record<string, unknown>[]): TopOrganization[] {
  const map = new Map<string, TopOrganization>();

  for (const booking of bookings) {
    const orgId = booking.organization_id as string;
    const orgData = booking.organizations as { company_name: string } | undefined;
    if (!orgId || !orgData) {
      continue;
    }

    const existing = map.get(orgId);
    const revenue = Number(booking.total_amount) || 0;

    if (existing) {
      existing.revenue += revenue;
      existing.bookings += 1;
    } else {
      map.set(orgId, { name: orgData.company_name, revenue, bookings: 1 });
    }
  }

  return Array.from(map.values())
    .sort((left, right) => right.revenue - left.revenue)
    .slice(0, TOP_ORGANISATIONS_LIMIT);
}

async function fetchCancellationRate(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  range: DateRange,
): Promise<number> {
  const { data } = await supabase
    .from('bookings')
    .select('booking_status')
    .not('organization_id', 'is', null)
    .gte('created_at', range.startDate)
    .lte('created_at', range.endDate);

  const allBookings = data || [];
  if (allBookings.length === 0) {
    return 0;
  }

  const cancelled = allBookings.filter((booking) => booking.booking_status === 'cancelled').length;
  const PERCENTAGE_MULTIPLIER = 100;
  return (cancelled / allBookings.length) * PERCENTAGE_MULTIPLIER;
}

function buildTimeline(bookings: BookingRecord[]): TimelineEntry[] {
  const map = new Map<string, TimelineEntry>();

  for (const booking of bookings) {
    const date = new Date(booking.created_at).toISOString().split('T')[0];
    const existing = map.get(date);

    if (existing) {
      existing.revenue += Number(booking.total_amount) || 0;
      existing.bookings += 1;
      existing.pilgrims += Number(booking.pilgrims_count) || 0;
    } else {
      map.set(date, {
        date,
        revenue: Number(booking.total_amount) || 0,
        bookings: 1,
        pilgrims: Number(booking.pilgrims_count) || 0,
      });
    }
  }

  return Array.from(map.values()).sort((left, right) => left.date.localeCompare(right.date));
}

function buildPaymentStatus(bookings: BookingRecord[]): PaymentStatusCounts {
  return {
    paid: bookings.filter((booking) => booking.payment_status === 'paid').length,
    deposit_paid: bookings.filter((booking) => booking.payment_status === 'deposit_paid').length,
    unpaid: bookings.filter((booking) => booking.payment_status === 'unpaid').length,
  };
}

function buildPaymentProviders(bookings: BookingRecord[]): PaymentProvider[] {
  const map = new Map<string, number>();

  for (const booking of bookings) {
    const provider = booking.payment_provider || 'unknown';
    map.set(provider, (map.get(provider) || 0) + 1);
  }

  return Array.from(map.entries())
    .map(([provider, count]) => ({
      provider: formatProviderName(provider),
      count,
    }))
    .sort((left, right) => right.count - left.count);
}

function formatProviderName(provider: string): string {
  if (provider === 'unknown') {
    return 'Onbekend';
  }
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}
