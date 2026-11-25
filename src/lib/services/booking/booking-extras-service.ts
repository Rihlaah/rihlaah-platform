import { extractExtrasErrorCode } from '@/lib/booking-extras/extras-assignment';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { BookingRefusalError, BookingRpcError, BookingTokenError } from './booking-errors';

import type {
  BookedExtraAssignment,
  ExtraAssignmentPayload,
} from '@/lib/booking-extras/extras-assignment';

// Card #612. The complete-profile page has no Supabase session: the link's
// completion token is the credential. It is validated here and again inside
// the RPCs (p_completion_token), and the RPCs run through the service-role
// client, which never leaves the server.

const INVALID_LINK_MESSAGE = 'Ongeldige of verlopen link';

interface TokenRow {
  booking_id: string;
  expires_at: string | null;
  used_at: string | null;
}

export async function resolveBookingIdForOpenToken(token: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_completion_tokens')
    .select('booking_id, expires_at, used_at')
    .eq('token', token)
    .maybeSingle<TokenRow>();

  if (error || !data || data.used_at) {
    throw new BookingTokenError(INVALID_LINK_MESSAGE);
  }
  if (data.expires_at && new Date(data.expires_at) < new Date()) {
    throw new BookingTokenError(INVALID_LINK_MESSAGE);
  }
  return data.booking_id;
}

function throwExtrasRpcError(message: string | undefined): never {
  const code = extractExtrasErrorCode(message);
  if (code) {
    throw new BookingRefusalError(code);
  }
  throw new BookingRpcError(`Extras assignment failed: ${message ?? 'Unknown error'}`);
}

export async function fetchBookingExtrasAssignment(input: {
  bookingId: string;
  token: string;
}): Promise<BookedExtraAssignment[]> {
  const { data, error } = await getSupabaseAdmin().rpc('get_booking_extras_assignment', {
    p_booking_id: input.bookingId,
    p_completion_token: input.token,
  });
  if (error) {
    throwExtrasRpcError(error.message);
  }
  return (data ?? []) as BookedExtraAssignment[];
}

export async function saveBookingExtrasAssignments(input: {
  token: string;
  extras: ExtraAssignmentPayload[];
}): Promise<void> {
  const bookingId = await resolveBookingIdForOpenToken(input.token);
  const supabase = getSupabaseAdmin();
  for (const extra of input.extras) {
    const { error } = await supabase.rpc('set_booking_pilgrim_extra_assignment', {
      p_booking_id: bookingId,
      p_extra_code: extra.extra_code,
      p_assignments: extra.assignments,
      p_completion_token: input.token,
    });
    if (error) {
      throwExtrasRpcError(error.message);
    }
  }
}
