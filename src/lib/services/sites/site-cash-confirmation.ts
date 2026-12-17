import 'server-only';

import { findLatestCompletionToken } from '@/lib/repositories/sites/site-booking-repository';
import { sendBookingConfirmation } from '@/lib/services/internal/internal-booking-confirmation-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #756: the success page mails the booking confirmation of a cash
// booking (handleCashPaymentEmail). A client site has no such page, so the
// result endpoint does it with the same steps: the newest completion token,
// else a new one, then sendBookingConfirmation. A failure is logged and never
// changes the answer, as on the page.

async function generateCompletionToken(bookingId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_generate_booking_completion_token', {
    p_booking_id: bookingId,
  });
  const rows = data as { token: string }[] | null;
  return !error && rows && rows.length > 0 ? rows[0]!.token : null;
}

async function mailCashConfirmation(input: { bookingId: string; organizationId: string }) {
  const token =
    (await findLatestCompletionToken(input.bookingId)) ??
    (await generateCompletionToken(input.bookingId));
  if (token) {
    await sendBookingConfirmation({ ...input, token });
  }
}

export async function sendCashConfirmation(input: {
  bookingId: string;
  organizationId: string;
}): Promise<void> {
  try {
    await mailCashConfirmation(input);
  } catch (error) {
    console.error('[sites] cash booking confirmation mail failed', {
      bookingId: input.bookingId,
      reason: error instanceof Error ? error.message : String(error),
    });
  }
}
