import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedActivationEmail } from '@/lib/email/account-activation';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

export interface ReinviteResult {
  success: boolean;
  message: string;
}

interface PilgrimRecord {
  id: string;
  first_name: string | null;
  email: string | null;
  organization_id: string;
  auth_user_id: string | null;
}

async function fetchPilgrim(pilgrimId: string): Promise<PilgrimRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('id, first_name, email, organization_id, auth_user_id')
    .eq('id', pilgrimId)
    .single();

  if (error || !data) {
    console.error('[reinvite] Error fetching pilgrim:', error);
    return null;
  }
  return data as PilgrimRecord;
}

function validatePilgrim(pilgrim: PilgrimRecord): string | null {
  if (!pilgrim.email) {
    return 'Deze pelgrim heeft geen e-mailadres.';
  }
  if (!pilgrim.auth_user_id) {
    return 'Deze pelgrim heeft geen gekoppeld account.';
  }
  return null;
}

async function fetchUserId(authUserId: string, organizationId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('id')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .single();
  return data?.id ?? null;
}

async function isWithinActivationWindow(userId: string, organizationId: string): Promise<boolean> {
  await getSupabaseAdmin().rpc('update_pilgrim_status_for_user', {
    p_user_id: userId,
    p_organization_id: organizationId,
  });

  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('status')
    .eq('id', userId)
    .eq('organization_id', organizationId)
    .single();

  return data?.status === 'active';
}

async function fetchUpcomingTripName(pilgrimId: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const today = new Date().toISOString().split('T')[0];

  const { data: upcoming } = await supabase
    .from('trip_pilgrims')
    .select('trips(name, start_date)')
    .eq('pilgrim_id', pilgrimId)
    .gte('trips.start_date', today)
    .order('trips.start_date', { ascending: true })
    .limit(1)
    .single();

  if (upcoming?.trips && !Array.isArray(upcoming.trips)) {
    return (upcoming.trips as { name: string }).name ?? null;
  }

  const { data: recent } = await supabase
    .from('trip_pilgrims')
    .select('trips(name, start_date)')
    .eq('pilgrim_id', pilgrimId)
    .order('trips.start_date', { ascending: false })
    .limit(1)
    .single();

  if (recent?.trips && !Array.isArray(recent.trips)) {
    return (recent.trips as { name: string }).name ?? null;
  }

  return null;
}

async function buildAndSendEmail(params: {
  email: string;
  firstName: string | null;
  pilgrimId: string;
  organizationId: string;
}): Promise<boolean> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  const { data: linkData, error: linkError } = await getSupabaseAdmin().auth.admin.generateLink({
    type: 'recovery',
    email: params.email,
    options: { redirectTo: `${siteUrl}/reset-password` },
  });

  if (linkError || !linkData?.properties?.action_link) {
    console.error('[reinvite] Error generating activation link:', linkError);
    return false;
  }

  const [tripName, { branding }] = await Promise.all([
    fetchUpcomingTripName(params.pilgrimId),
    getOrganizationBranding(params.organizationId),
  ]);

  await sendBrandedActivationEmail({
    to: params.email,
    firstName: params.firstName || 'Beste klant',
    tripName: tripName ?? undefined,
    activationLink: linkData.properties.action_link,
    branding,
    ccOrganization: true,
    organizationId: params.organizationId,
  });

  return true;
}

export interface WindowStatus {
  isWindowOpen: boolean;
  availableFrom: string | null;
}

export async function computeWindowStatus(pilgrimId: string): Promise<WindowStatus> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select(
      'trips(start_date, end_date, show_schedule_days_before_departure, auto_deactivate_pilgrims_days_after_trip)',
    )
    .eq('pilgrim_id', pilgrimId);

  if (error || !data) {
    return { isWindowOpen: false, availableFrom: null };
  }

  type TripRow = {
    start_date: string;
    end_date: string;
    show_schedule_days_before_departure: number | null;
    auto_deactivate_pilgrims_days_after_trip: number | null;
  };

  let earliestFutureOpen: Date | null = null;

  for (const row of data) {
    const trip = row.trips as unknown as TripRow | null;
    if (!trip?.start_date || !trip?.end_date) {
      continue;
    }

    const windowStart = new Date(trip.start_date);
    windowStart.setDate(windowStart.getDate() - (trip.show_schedule_days_before_departure ?? 0));
    windowStart.setHours(0, 0, 0, 0);

    const windowEnd = new Date(trip.end_date);
    windowEnd.setDate(windowEnd.getDate() + (trip.auto_deactivate_pilgrims_days_after_trip ?? 0));
    windowEnd.setHours(23, 59, 59, 999);

    if (today >= windowStart && today <= windowEnd) {
      return { isWindowOpen: true, availableFrom: null };
    }

    if (windowStart > today && (!earliestFutureOpen || windowStart < earliestFutureOpen)) {
      earliestFutureOpen = windowStart;
    }
  }

  const availableFrom = earliestFutureOpen
    ? earliestFutureOpen.toLocaleDateString('nl-NL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  return { isWindowOpen: false, availableFrom };
}

export async function reinvitePilgrim(pilgrimId: string): Promise<ReinviteResult> {
  try {
    const pilgrim = await fetchPilgrim(pilgrimId);
    if (!pilgrim) {
      return { success: false, message: 'Pelgrim niet gevonden.' };
    }

    const validationError = validatePilgrim(pilgrim);
    if (validationError) {
      return { success: false, message: validationError };
    }

    const userId = await fetchUserId(pilgrim.auth_user_id!, pilgrim.organization_id);
    if (!userId) {
      return { success: false, message: 'Gebruikersaccount niet gevonden.' };
    }

    const withinWindow = await isWithinActivationWindow(userId, pilgrim.organization_id);

    if (!withinWindow) {
      return {
        success: false,
        message:
          'Uitnodiging sturen is alleen mogelijk als de pelgrim binnen het activatievenster van hun reis valt.',
      };
    }

    const sent = await buildAndSendEmail({
      email: pilgrim.email!,
      firstName: pilgrim.first_name,
      pilgrimId,
      organizationId: pilgrim.organization_id,
    });

    if (!sent) {
      return { success: false, message: 'Versturen van e-mail mislukt.' };
    }

    return { success: true, message: 'Uitnodiging is verstuurd.' };
  } catch (error) {
    console.error('[reinvite] Unexpected error:', error);
    return { success: false, message: 'Er is een fout opgetreden.' };
  }
}
