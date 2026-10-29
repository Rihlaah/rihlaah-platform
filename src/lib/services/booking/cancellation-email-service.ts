import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedBookingCancellationEmail } from '@/lib/email';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { findMainBooker, formatCustomerName } from './main-booker-resolver';

import type { BookingEmailResult, BookingPilgrim } from './booking-types';
import type { RefundDetails } from '@/emails/BookingCancellationEmail';

interface BookingForCancellation {
  id: string;
  booking_number: string;
  organization_id: string;
  booking_pilgrims: BookingPilgrim[] | null;
}

async function fetchBookingForCancellation(
  bookingId: string,
): Promise<BookingForCancellation | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, organization_id,
       booking_pilgrims(id, first_name, last_name, email, type)`,
    )
    .eq('id', bookingId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as unknown as BookingForCancellation;
}

interface SendCancellationParams {
  bookingId: string;
  refundDetails: RefundDetails;
}

/**
 * Server actions receive untrusted input, so the optional `pending` flag is
 * only forwarded when it is a real boolean. Returns null for any other value.
 */
export function normalizeRefundDetails(refundDetails: RefundDetails): RefundDetails | null {
  const { pending } = refundDetails;
  if (pending !== undefined && typeof pending !== 'boolean') {
    return null;
  }
  return {
    total: refundDetails.total,
    stripe: refundDetails.stripe,
    cash: refundDetails.cash,
    pending: pending === true,
  };
}

export async function sendBookingCancellationEmail(
  params: SendCancellationParams,
): Promise<BookingEmailResult> {
  try {
    const refundDetails = normalizeRefundDetails(params.refundDetails);
    if (!refundDetails) {
      return { success: false, message: 'Ongeldige terugbetalingsgegevens' };
    }

    const booking = await fetchBookingForCancellation(params.bookingId);
    if (!booking) {
      return { success: false, message: 'Boeking niet gevonden' };
    }

    const mainBooker = findMainBooker(booking.booking_pilgrims);
    if (!mainBooker?.email) {
      return { success: false, message: 'Geen e-mailadres gevonden voor de hoofdboeker' };
    }

    const { branding } = await getOrganizationBranding(booking.organization_id);

    const emailResult = await sendBrandedBookingCancellationEmail({
      to: mainBooker.email,
      customerName: formatCustomerName(mainBooker),
      bookingNumber: booking.booking_number,
      refundDetails,
      branding,
      organizationId: booking.organization_id,
    });

    if (!emailResult.success) {
      return { success: false, message: 'Kon de email niet versturen' };
    }

    return { success: true, message: `Annuleringsbevestiging gestuurd naar ${mainBooker.email}` };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden';
    return { success: false, message, error: message };
  }
}
