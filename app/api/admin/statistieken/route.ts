import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

// Create admin client
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

export async function GET(req: NextRequest) {
  try {
    // Get query parameters
    const searchParams = req.nextUrl.searchParams;
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');

    if (!startDate || !endDate) {
      return NextResponse.json({ error: 'start_date and end_date are required' }, { status: 400 });
    }

    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('[admin/statistieken] No authorization header found');
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Create Supabase client to verify user with token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    // Verify user with access token
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      console.log('[admin/statistieken] Auth failed:', authError);
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Check if user is admin using admin client
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('auth_user_id', user.id)
      .single();

    const { hasRole } = await import('@/lib/roleUtils');
    if (dbError || !dbUser || !hasRole(dbUser.role, 'admin')) {
      return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 403 });
    }

    console.log('[admin/statistieken] Fetching admin statistics for:', user.id);

    // 1. Omzet & Breakdown (over alle organisaties) - via RPC functie
    // FIX: Gebruik RPC functie voor database aggregatie (exact zoals Organizer route)
    // Dit voorkomt JavaScript floating point errors en zorgt voor consistente datum handling
    const { data: coreStats, error: rpcError } = await supabaseAdmin.rpc('rpc_get_admin_stats', {
      p_start_date: startDate,
      p_end_date: endDate,
    });

    if (rpcError) {
      console.error('[admin/statistieken] RPC error:', rpcError);
      return NextResponse.json(
        { error: 'Failed to fetch statistics', details: rpcError.message },
        { status: 500 },
      );
    }

    // Extract core stats from RPC result
    const totalRevenue = Number(coreStats?.total_revenue || 0);
    const roomsRevenue = Number(coreStats?.rooms_revenue || 0);
    const extrasRevenue = Number(coreStats?.extras_revenue || 0);
    const totalBookings = coreStats?.total_bookings || 0;
    const newPilgrims = coreStats?.new_pilgrims || 0;

    // Haal bookings data op voor timeline, payment status en providers (alleen confirmed)
    const { data: bookingsData, error: bookingsError } = await supabaseAdmin
      .from('bookings')
      .select(
        'payment_status, payment_provider, booking_status, created_at, total_amount, pilgrims_count',
      )
      .not('organisation_id', 'is', null) // Exclude orphan bookings
      .eq('booking_status', 'confirmed') // Alleen confirmed boekingen
      .gte('created_at', startDate)
      .lte('created_at', endDate);

    if (bookingsError) {
      console.error('[admin/statistieken] Error fetching bookings for timeline:', bookingsError);
      // Continue with RPC stats, but timeline/payment data will be empty
    }

    const validBookings = bookingsData || [];

    // 2. Actieve Organisaties (laatste 5 dagen login voor organisator of guide)
    const fiveDaysAgo = new Date();
    fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);
    fiveDaysAgo.setHours(0, 0, 0, 0);

    // Query voor organisatoren
    const { data: activeOrganisatoren, error: organisatorenError } = await supabaseAdmin
      .from('users')
      .select('organisatie_id, last_login, organisaties!inner(id, bedrijfsnaam)')
      .contains('role', ['organisator'])
      .not('organisatie_id', 'is', null)
      .gte('last_login', fiveDaysAgo.toISOString());

    // Query voor guides
    const { data: activeGuides, error: guidesError } = await supabaseAdmin
      .from('users')
      .select('organisatie_id, last_login, organisaties!inner(id, bedrijfsnaam)')
      .contains('role', ['guide'])
      .not('organisatie_id', 'is', null)
      .gte('last_login', fiveDaysAgo.toISOString());

    const activeUsers = [...(activeOrganisatoren || []), ...(activeGuides || [])];

    // Groepeer per organisatie en neem de meest recente login
    const orgActivityMap = new Map<string, { name: string; lastLogin: string }>();

    activeUsers.forEach((user: any) => {
      if (user.organisatie_id && user.organisaties) {
        const orgId = user.organisatie_id;
        const orgName = user.organisaties.bedrijfsnaam;
        const lastLogin = user.last_login;

        if (
          !orgActivityMap.has(orgId) ||
          new Date(lastLogin) > new Date(orgActivityMap.get(orgId)!.lastLogin)
        ) {
          orgActivityMap.set(orgId, { name: orgName, lastLogin });
        }
      }
    });

    const activeOrganisationsList = Array.from(orgActivityMap.values());

    // Haal alle organisaties op om inactieve te vinden
    const { data: allOrganisations, error: allOrgsError } = await supabaseAdmin
      .from('organisaties')
      .select('id, bedrijfsnaam');

    // Vind inactieve organisaties (geen recente login van organisator/guide)
    const inactiveOrganisationsList: Array<{ name: string; lastLogin: string | null }> = [];
    const activeOrgIds = new Set(activeUsers.map((u: any) => u.organisatie_id).filter(Boolean));

    if (allOrganisations) {
      for (const org of allOrganisations) {
        const isActive = activeOrgIds.has(org.id);

        if (!isActive) {
          // Zoek de laatste login voor deze organisatie (kan null zijn)
          const { data: lastOrgLogin } = await supabaseAdmin
            .from('users')
            .select('last_login')
            .eq('organisatie_id', org.id)
            .contains('role', ['organisator'])
            .order('last_login', { ascending: false })
            .limit(1)
            .maybeSingle();

          const { data: lastGuideLogin } = await supabaseAdmin
            .from('users')
            .select('last_login')
            .eq('organisatie_id', org.id)
            .contains('role', ['guide'])
            .order('last_login', { ascending: false })
            .limit(1)
            .maybeSingle();

          // Neem de meest recente login
          const lastLogin =
            !lastOrgLogin?.last_login && !lastGuideLogin?.last_login
              ? null
              : !lastOrgLogin?.last_login
                ? lastGuideLogin?.last_login || null
                : !lastGuideLogin?.last_login
                  ? lastOrgLogin.last_login
                  : new Date(lastOrgLogin.last_login) > new Date(lastGuideLogin.last_login)
                    ? lastOrgLogin.last_login
                    : lastGuideLogin.last_login;

          inactiveOrganisationsList.push({
            name: org.bedrijfsnaam,
            lastLogin: lastLogin,
          });
        }
      }
    }

    const activeOrganisationsCount = activeOrganisationsList.length;

    // 3. Huidige Actieve Pelgrims (Snapshot - gepland/op_reis trips)
    const { data: activeTrips, error: tripsError } = await supabaseAdmin
      .from('trips')
      .select('id')
      .in('status', ['gepland', 'op_reis']);

    let activePilgrimsCount = 0;
    if (activeTrips && activeTrips.length > 0) {
      const activeTripIds = activeTrips.map((t) => t.id);
      const { count, error: pilgrimsCountError } = await supabaseAdmin
        .from('trip_pilgrims')
        .select('*', { count: 'exact', head: true })
        .in('trip_id', activeTripIds);

      if (!pilgrimsCountError) {
        activePilgrimsCount = count || 0;
      }
    }

    // 4. Top 5 Organisaties op basis van omzet (alleen confirmed boekingen)
    // FIX: Filter direct in query (consistent met Organizer route)
    const { data: bookingsByOrg, error: orgBookingsError } = await supabaseAdmin
      .from('bookings')
      .select('organisation_id, total_amount, organisaties!inner(bedrijfsnaam)')
      .eq('booking_status', 'confirmed') // FIX: Alleen confirmed boekingen
      .not('organisation_id', 'is', null) // Exclude orphan bookings
      .gte('created_at', startDate)
      .lte('created_at', endDate);

    // Alle bookings zijn nu al 'confirmed' (gefilterd in query)
    const validBookingsByOrg = bookingsByOrg || [];

    // Groepeer per organisatie
    const orgRevenueMap = new Map<string, { name: string; revenue: number; bookings: number }>();

    validBookingsByOrg.forEach((booking: any) => {
      if (booking.organisation_id && booking.organisaties) {
        const orgId = booking.organisation_id;
        const orgName = booking.organisaties.bedrijfsnaam;
        const revenue = Number(booking.total_amount) || 0;

        if (orgRevenueMap.has(orgId)) {
          const existing = orgRevenueMap.get(orgId)!;
          existing.revenue += revenue;
          existing.bookings += 1;
        } else {
          orgRevenueMap.set(orgId, { name: orgName, revenue, bookings: 1 });
        }
      }
    });

    const topOrganisations = Array.from(orgRevenueMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // 5. Timeline (omzet, aantal boekingen en nieuwe pelgrims per dag) - alleen confirmed boekingen
    // FIX: Gebruik validBookings die al gefilterd zijn op confirmed
    const timelineMap = new Map<string, { revenue: number; bookings: number; pilgrims: number }>();

    validBookings.forEach((booking: any) => {
      const date = new Date(booking.created_at).toISOString().split('T')[0];
      const revenue = Number(booking.total_amount) || 0;
      const pilgrims = Number(booking.pilgrims_count) || 0;

      if (timelineMap.has(date)) {
        const existing = timelineMap.get(date)!;
        existing.revenue += revenue;
        existing.bookings += 1;
        existing.pilgrims += pilgrims;
      } else {
        timelineMap.set(date, { revenue, bookings: 1, pilgrims });
      }
    });

    const timeline = Array.from(timelineMap.entries())
      .map(([date, data]) => ({
        date,
        revenue: data.revenue,
        bookings: data.bookings,
        pilgrims: data.pilgrims,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // 6. Betalingsstatus (alleen confirmed boekingen)
    // FIX: validBookings is al gefilterd op confirmed
    const paymentStatusCounts = {
      paid: validBookings.filter((b) => b.payment_status === 'paid').length,
      deposit_paid: validBookings.filter((b) => b.payment_status === 'deposit_paid').length,
      unpaid: validBookings.filter((b) => b.payment_status === 'unpaid').length,
    };

    // 7. Betaalmethodes (Payment Providers) - alleen confirmed boekingen
    // FIX: validBookings is al gefilterd op confirmed
    const paymentProviderMap = new Map<string, number>();

    validBookings.forEach((booking: any) => {
      const provider = booking.payment_provider || 'unknown';
      const currentCount = paymentProviderMap.get(provider) || 0;
      paymentProviderMap.set(provider, currentCount + 1);
    });

    // 8. Annuleringspercentage (optioneel - voor context)
    // Haal alle boekingen op (inclusief cancelled) voor cancellation rate berekening
    const { data: allBookingsForCancellationRate, error: allBookingsError } = await supabaseAdmin
      .from('bookings')
      .select('booking_status')
      .not('organisation_id', 'is', null)
      .gte('created_at', startDate)
      .lte('created_at', endDate);

    const totalBookingsIncludingCancelled = allBookingsForCancellationRate?.length || 0;
    const cancelledCount =
      allBookingsForCancellationRate?.filter((b) => b.booking_status === 'cancelled').length || 0;
    const cancellationRate =
      totalBookingsIncludingCancelled > 0
        ? (cancelledCount / totalBookingsIncludingCancelled) * 100
        : 0;

    // Converteer naar array en sorteer van hoog naar laag
    const paymentProviders = Array.from(paymentProviderMap.entries())
      .map(([provider, count]) => ({
        provider:
          provider === 'unknown'
            ? 'Onbekend'
            : provider.charAt(0).toUpperCase() + provider.slice(1),
        count,
      }))
      .sort((a, b) => b.count - a.count);

    // Return response
    const response = {
      kpis: {
        total_revenue: totalRevenue,
        rooms_revenue: roomsRevenue,
        extras_revenue: extrasRevenue,
        total_bookings: totalBookings,
        active_pilgrims: activePilgrimsCount,
        active_organisations: activeOrganisationsCount,
        cancellation_rate: cancellationRate, // Percentage geannuleerde boekingen
      },
      organisations: {
        active_count: activeOrganisationsCount,
        active_list: activeOrganisationsList.map((org) => ({
          name: org.name,
          last_login: org.lastLogin,
        })),
        inactive_list: inactiveOrganisationsList,
      },
      top_organisations: topOrganisations,
      timeline: timeline,
      payment_status: paymentStatusCounts,
      payment_providers: paymentProviders,
    };

    return NextResponse.json(response);
  } catch (error: any) {
    console.error('[admin/statistieken] Exception:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error.message || 'Unknown error' },
      { status: 500 },
    );
  }
}
