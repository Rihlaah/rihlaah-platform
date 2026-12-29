import { extractExtrasErrorCode } from '@/lib/booking-extras/extras-assignment';
import { mergeAssignmentsForPartialToken } from '@/lib/booking-extras/partial-extras';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { BookingRefusalError, BookingRpcError, BookingTokenError } from './booking-errors';
import { assertPersonsWithinScope, fetchCompletionTokenScope } from './completion-token-scope';

import type { LocalizedMessage } from './booking-errors';
import type {
  BookedExtraAssignment,
  ExtraAssignmentPayload,
} from '@/lib/booking-extras/extras-assignment';

// Card #612. The complete-profile page has no Supabase session: the link's
// completion token is the credential. It is validated here and again inside
// the RPCs (p_completion_token), and the RPCs run through the service-role
// client, which never leaves the server.

const INVALID_LINK_MESSAGE: LocalizedMessage = { key: 'public.completeProfile.api.invalidLink' };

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

/**
 * A partial token (card #647) may only assign its own persons. The RPC sets the
 * whole distribution of an extra, so the other persons' current rows are sent
 * along unchanged.
 */
async function scopePayloadsToToken(
  bookingId: string,
  input: { token: string; extras: ExtraAssignmentPayload[] },
): Promise<ExtraAssignmentPayload[]> {
  const scope = await fetchCompletionTokenScope(input.token);
  if (!scope.isPartial) {
    return input.extras;
  }
  assertPersonsWithinScope({
    scope,
    submittedIds: input.extras.flatMap((extra) =>
      extra.assignments.map((entry) => entry.booking_pilgrim_id),
    ),
    requireAll: false,
  });
  const current = await fetchBookingExtrasAssignment({ bookingId, token: input.token });
  return mergeAssignmentsForPartialToken({
    payloads: input.extras,
    current,
    bookingPilgrimIds: scope.bookingPilgrimIds,
  });
}

export async function saveBookingExtrasAssignments(input: {
  token: string;
  extras: ExtraAssignmentPayload[];
}): Promise<void> {
  const bookingId = await resolveBookingIdForOpenToken(input.token);
  const extras = await scopePayloadsToToken(bookingId, input);
  const supabase = getSupabaseAdmin();
  for (const extra of extras) {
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
