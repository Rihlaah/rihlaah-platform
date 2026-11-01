import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { BookingResultState } from './booking-result-state';

// The purchase analytics event is sent exactly once per booking (card #480,
// contract §C.9): bookings.purchase_event_sent_at is claimed through
// rpc_claim_purchase_event, which answers true only for the first caller.
// Cash bookings claim when the booking is created (first success page);
// online bookings only once the stored payment status is paid/deposit_paid.

const MISSING_FUNCTION_CODES = ['42883', 'PGRST202'];

interface RpcError {
  code?: string;
  message: string;
}

export function isPurchaseEventDue(state: BookingResultState): boolean {
  return state === 'paid' || state === 'cash_received';
}

function logClaimFailure(bookingId: string, error: RpcError): void {
  const reason = MISSING_FUNCTION_CODES.includes(error.code ?? '')
    ? 'rpc_claim_purchase_event does not exist yet; purchase event not sent'
    : 'rpc_claim_purchase_event failed; purchase event not sent';
  console.warn(`[booking/success] ${reason}`, { bookingId, code: error.code });
}

export async function claimPurchaseEvent(bookingId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_claim_purchase_event', {
    p_booking_id: bookingId,
  });
  if (error) {
    logClaimFailure(bookingId, error);
    return false;
  }
  return data === true;
}

export async function claimPurchaseEventIfDue(
  bookingId: string,
  state: BookingResultState,
): Promise<boolean> {
  return isPurchaseEventDue(state) ? claimPurchaseEvent(bookingId) : false;
}
