import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedActivationEmail } from '@/lib/email/account-activation';
import { sendAlert } from '@/lib/monitoring/alert';
import { refusePilgrimAccess } from '@/lib/services/pilgrim/pilgrim-organization-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { formatDateDutch } from '@/lib/utils/date-utils';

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

interface UpcomingTripDetails {
  name: string | null;
  startDate: string | null;
  endDate: string | null;
}

interface NestedTripRow {
  trip_name: string;
  start_date: string;
  end_date: string;
}

function extractTripDetails(
  row: { trips: NestedTripRow | NestedTripRow[] | null } | null,
): UpcomingTripDetails | null {
  if (!row?.trips || Array.isArray(row.trips)) {
    return null;
  }
  return {
    name: row.trips.trip_name ?? null,
    startDate: row.trips.start_date ?? null,
    endDate: row.trips.end_date ?? null,
  };
}

async function fetchUpcomingTripDetails(pilgrimId: string): Promise<UpcomingTripDetails | null> {
  const supabase = getSupabaseAdmin();
  const today = new Date().toISOString().split('T')[0];

  const { data: upcoming } = await supabase
    .from('trip_pilgrims')
    .select('trips(trip_name, start_date, end_date)')
    .eq('pilgrim_id', pilgrimId)
    .gte('trips.start_date', today)
    .order('trips.start_date', { ascending: true })
    .limit(1)
    .single();

  const upcomingDetails = extractTripDetails(
    upcoming as { trips: NestedTripRow | NestedTripRow[] | null } | null,
  );
  if (upcomingDetails) {
    return upcomingDetails;
  }

  const { data: recent } = await supabase
    .from('trip_pilgrims')
    .select('trips(trip_name, start_date, end_date)')
    .eq('pilgrim_id', pilgrimId)
    .order('trips.start_date', { ascending: false })
    .limit(1)
    .single();

  return extractTripDetails(recent as { trips: NestedTripRow | NestedTripRow[] | null } | null);
}

// Name-only view kept for callers that only need the trip name
// (make-independent-service).
export async function fetchUpcomingTripName(pilgrimId: string): Promise<string | null> {
  const details = await fetchUpcomingTripDetails(pilgrimId);
  return details?.name ?? null;
}

function buildActivationEmailPayload(params: {
  email: string;
  firstName: string | null;
  organizationId: string;
  activationLink: string;
  tripDetails: UpcomingTripDetails | null;
  branding: Parameters<typeof sendBrandedActivationEmail>[0]['branding'];
}): Parameters<typeof sendBrandedActivationEmail>[0] {
  return {
    to: params.email,
    firstName: params.firstName || 'Beste klant',
    tripName: params.tripDetails?.name ?? undefined,
    tripStartDate: formatDateDutch(params.tripDetails?.startDate) || undefined,
    tripEndDate: formatDateDutch(params.tripDetails?.endDate) || undefined,
    activationLink: params.activationLink,
    branding: params.branding,
    ccOrganization: true,
    organizationId: params.organizationId,
    isOrganizer: false,
  };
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
    return false;
  }

  const [tripDetails, { branding }] = await Promise.all([
    fetchUpcomingTripDetails(params.pilgrimId),
    getOrganizationBranding(params.organizationId),
  ]);

  await sendBrandedActivationEmail(
    buildActivationEmailPayload({
      email: params.email,
      firstName: params.firstName,
      organizationId: params.organizationId,
      activationLink: linkData.properties.action_link,
      tripDetails,
      branding,
    }),
  );

  return true;
}

export interface WindowStatus {
  isWindowOpen: boolean;
  availableFrom: string | null;
}

const END_OF_DAY_HOUR = 23;
const END_OF_DAY_MINUTE = 59;
const END_OF_DAY_SECOND = 59;
const END_OF_DAY_MILLISECOND = 999;

type TripRow = {
  start_date: string;
  end_date: string;
  show_schedule_days_before_departure: number | null;
  auto_deactivate_pilgrims_days_after_trip: number | null;
};

function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function endOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(END_OF_DAY_HOUR, END_OF_DAY_MINUTE, END_OF_DAY_SECOND, END_OF_DAY_MILLISECOND);
  return result;
}

function computeTripWindow(trip: TripRow): { windowStart: Date; windowEnd: Date } {
  const windowStart = new Date(trip.start_date);
  windowStart.setDate(windowStart.getDate() - (trip.show_schedule_days_before_departure ?? 0));

  const windowEnd = new Date(trip.end_date);
  windowEnd.setDate(windowEnd.getDate() + (trip.auto_deactivate_pilgrims_days_after_trip ?? 0));

  return { windowStart: startOfDay(windowStart), windowEnd: endOfDay(windowEnd) };
}

function formatDutchDate(date: Date): string {
  return date.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
}

function hasOpenWindow(trips: TripRow[], today: Date): boolean {
  return trips.some((trip) => {
    const { windowStart, windowEnd } = computeTripWindow(trip);
    return today >= windowStart && today <= windowEnd;
  });
}

function findEarliestFutureOpen(trips: TripRow[], today: Date): Date | null {
  let earliest: Date | null = null;
  for (const trip of trips) {
    const { windowStart } = computeTripWindow(trip);
    if (windowStart > today && (!earliest || windowStart < earliest)) {
      earliest = windowStart;
    }
  }
  return earliest;
}

async function fetchPilgrimTripRows(pilgrimId: string): Promise<TripRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select(
      'trips(start_date, end_date, show_schedule_days_before_departure, auto_deactivate_pilgrims_days_after_trip)',
    )
    .eq('pilgrim_id', pilgrimId);

  if (error || !data) {
    return [];
  }

  return data
    .map((row) => row.trips as unknown as TripRow | null)
    .filter((trip): trip is TripRow => Boolean(trip?.start_date && trip?.end_date));
}

export async function computeWindowStatus(pilgrimId: string): Promise<WindowStatus> {
  const today = startOfDay(new Date());
  const trips = await fetchPilgrimTripRows(pilgrimId);

  if (hasOpenWindow(trips, today)) {
    return { isWindowOpen: true, availableFrom: null };
  }

  const earliestFutureOpen = findEarliestFutureOpen(trips, today);
  return {
    isWindowOpen: false,
    availableFrom: earliestFutureOpen ? formatDutchDate(earliestFutureOpen) : null,
  };
}

export async function reinvitePilgrim(pilgrimId: string): Promise<ReinviteResult> {
  try {
    const pilgrim = await fetchPilgrim(pilgrimId);
    if (!pilgrim) {
      return { success: false, message: 'Pelgrim niet gevonden.' };
    }

    const refusal = await refusePilgrimAccess(pilgrim.organization_id);
    if (refusal) {
      return refusal;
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
  } catch {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.reinvite-pilgrim.unhandled',
      title: 'Unhandled error reinviting a pilgrim',
      context: { pilgrimId },
    });
    return { success: false, message: 'Er is een fout opgetreden.' };
  }
}
