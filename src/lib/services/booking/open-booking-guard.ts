import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { BookingConflictError } from './booking-errors';

export const OPEN_BOOKING_MESSAGE =
  'Er staat al een boeking open voor dit e-mailadres en deze reis.';

interface OpenBookingLookup {
  organizationId: string;
  tripId: string;
  email: string;
}

// ilike treats % and _ as wildcards; "_" is common in e-mail addresses.
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

async function hasOpenBooking(lookup: OpenBookingLookup): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('id, bookings!inner(id)')
    .eq('type', 'main')
    .ilike('email', escapeLikePattern(lookup.email.trim()))
    .eq('bookings.organization_id', lookup.organizationId)
    .eq('bookings.trip_id', lookup.tripId)
    .eq('bookings.booking_status', 'pending')
    .limit(1);
  if (error) {
    throw new Error(`open booking lookup failed: ${error.message}`);
  }
  return (data ?? []).length > 0;
}

// A booker who is still mid-payment on a trip cannot open a second booking
// for the same e-mail address: paid and cancelled bookings no longer count
// (card #400).
export async function assertNoOpenBookingForEmail(lookup: OpenBookingLookup): Promise<void> {
  if (!lookup.email.trim()) {
    return;
  }
  if (await hasOpenBooking(lookup)) {
    throw new BookingConflictError(OPEN_BOOKING_MESSAGE);
  }
}
