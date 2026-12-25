import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';

import { rowOrThrow } from './site-read-result';

// Card #756: bookings as the site API sees them. A booking is only ever read
// together with the organization of the site key; another organization's
// booking reads exactly like an unknown one.

export interface SiteResultBookingRow {
  id: string;
  booking_number: string;
  organization_id: string;
  trip_id: string;
  pilgrims_count: number | null;
  total_amount: number | null;
  deposit_amount: number | null;
  payment_method: string | null;
  payment_provider: string | null;
  payment_status: string | null;
  booking_status: string | null;
}

export interface SiteResultTripRow {
  trip_name: string;
  slug: string | null;
  start_date: string | null;
  end_date: string | null;
}

const RESULT_BOOKING_COLUMNS =
  'id, booking_number, organization_id, trip_id, pilgrims_count, total_amount, deposit_amount, payment_method, payment_provider, payment_status, booking_status';
const RESULT_TRIP_COLUMNS = 'trip_name, slug, start_date, end_date';

/** True when the booking exists and belongs to the organization. */
export async function isBookingOfOrganization(input: {
  bookingId: string;
  organizationId: string;
}): Promise<boolean> {
  const result = await getSupabaseAdmin()
    .from('bookings')
    .select('id')
    .eq('id', input.bookingId)
    .eq('organization_id', input.organizationId)
    .maybeSingle();
  return rowOrThrow<{ id: string }>(result, 'booking owner') !== null;
}

export async function findResultBooking(input: {
  bookingId: string;
  organizationId: string;
}): Promise<SiteResultBookingRow | null> {
  const result = await getSupabaseAdmin()
    .from('bookings')
    .select(RESULT_BOOKING_COLUMNS)
    .eq('id', input.bookingId)
    .eq('organization_id', input.organizationId)
    .maybeSingle();
  return rowOrThrow<SiteResultBookingRow>(result, 'result booking');
}

export async function findResultTrip(input: {
  tripId: string;
  organizationId: string;
}): Promise<SiteResultTripRow | null> {
  const result = await getSupabaseAdmin()
    .from('trips')
    .select(RESULT_TRIP_COLUMNS)
    .eq('id', input.tripId)
    .eq('organization_id', input.organizationId)
    .eq('type', UMRAH_TRIP_TYPE)
    .maybeSingle();
  return rowOrThrow<SiteResultTripRow>(result, 'result trip');
}

/** The newest completion token of the booking, as the success page reuses it. */
export async function findLatestCompletionToken(bookingId: string): Promise<string | null> {
  const result = await getSupabaseAdmin()
    .from('booking_completion_tokens')
    .select('token')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return rowOrThrow<{ token: string }>(result, 'completion token')?.token ?? null;
}

export interface BookingAnalyticsEventRow {
  trip_id: string;
  session_id: string;
  event_type: string;
  device_type: string;
  metadata: Record<string, unknown> | null;
}

/** One insert for the batch, with the service role (the anon client is never used here). */
export async function insertBookingAnalyticsEvents(
  rows: BookingAnalyticsEventRow[],
): Promise<void> {
  const { error } = await getSupabaseAdmin().from('booking_analytics_events').insert(rows);
  if (error) {
    console.error('[sites] booking analytics insert failed', error);
    throw new Error('booking analytics insert failed');
  }
}
