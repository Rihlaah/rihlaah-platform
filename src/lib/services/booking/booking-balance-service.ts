import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { type BookingBalance, parseBookingBalance } from '@/lib/utils/booking-balance-summary';

/**
 * Reads public.booking_balance for one booking through the service-role
 * client. Returns null when the function is missing or fails, so callers
 * choose their own safe fallback.
 */
export async function fetchBookingBalance(bookingId: string): Promise<BookingBalance | null> {
  const { data, error } = await getSupabaseAdmin().rpc('booking_balance', {
    p_booking_id: bookingId,
  });
  if (error) {
    return null;
  }
  return parseBookingBalance(data);
}
