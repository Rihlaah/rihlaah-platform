import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { TransformedMainBooker } from './main-booker-transformer';

interface BookingRpcResult {
  booking_id: string;
  booking_number: string;
  created_at: string;
  payment_status: string;
  booking_status: string;
  version: number;
}

interface BookingRpcParams {
  organizationId: string;
  tripId: string;
  tripCode: string;
  mainBooker: TransformedMainBooker;
  roomSelection: unknown[];
  pilgrimsCount: number;
  paymentMethod: string;
  // Passed to the RPC untouched, including the persons_amount /
  // persons_discount_amount keys the public booking flow adds.
  calculatedAmounts: unknown;
  extrasSelection: unknown[] | null;
  paymentProvider: string | null;
  travelers: Record<string, number> | null;
  discountCodeId: string | null;
  discountAmount: number;
}

function translateRpcError(message: string): string {
  if (message.includes('DISCOUNT_LIMIT_REACHED') || message === 'DISCOUNT_LIMIT_REACHED') {
    return 'Deze kortingscode is niet meer beschikbaar.';
  }
  // Card #563: the database guard for a departed trip.
  if (message.startsWith('TRIP_DEPARTED')) {
    return 'Reis is al vertrokken; boeken is niet meer mogelijk.';
  }
  return message || 'Failed to create booking';
}

export async function callCreateBookingRpc(params: BookingRpcParams): Promise<BookingRpcResult> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_create_booking_with_pilgrims', {
    p_organization_id: params.organizationId,
    p_trip_id: params.tripId,
    p_trip_code: params.tripCode,
    p_main_booker: params.mainBooker,
    p_room_selection: params.roomSelection,
    p_pilgrims_count: params.pilgrimsCount,
    p_payment_method: params.paymentMethod,
    p_calculated_amounts: params.calculatedAmounts,
    p_extras_selection: params.extrasSelection,
    p_payment_provider: params.paymentProvider,
    p_travelers: params.travelers,
    p_discount_code_id: params.discountCodeId,
    p_discount_amount: params.discountAmount,
  });

  if (error) {
    throw new Error(translateRpcError(error.message));
  }

  if (!data || data.length === 0) {
    throw new Error('Booking creation returned no result');
  }

  return data[0] as BookingRpcResult;
}
