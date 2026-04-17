import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedBookingCancellationEmail } from '@/lib/email';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { findMainBooker, formatCustomerName } from './main-booker-resolver';

import type { BookingEmailResult, BookingPilgrim } from './booking-types';
import type { RefundDetails } from '@/emails/BookingCancellationEmail';

interface BookingForCancellation {
  id: string;
  booking_number: string;
  organisation_id: string;
  booking_pilgrims: BookingPilgrim[] | null;
}

async function fetchBookingForCancellation(
  bookingId: string,
): Promise<BookingForCancellation | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, organisation_id,
       booking_pilgrims(id, first_name, last_name, email, type)`,
    )
    .eq('id', bookingId)
    .single();

  if (error || !data) {
    console.error('[cancellationEmail] Booking fetch error:', error);
    return null;
  }
  return data as unknown as BookingForCancellation;
}

interface SendCancellationParams {
  bookingId: string;
  refundDetails: RefundDetails;
}

export async function sendBookingCancellationEmail(
  params: SendCancellationParams,
): Promise<BookingEmailResult> {
  try {
    const booking = await fetchBookingForCancellation(params.bookingId);
    if (!booking) {
      return { success: false, message: 'Boeking niet gevonden' };
    }

    const mainBooker = findMainBooker(booking.booking_pilgrims);
    if (!mainBooker?.email) {
      return { success: false, message: 'Geen e-mailadres gevonden voor de hoofdboeker' };
    }

    const { branding } = await getOrganizationBranding(booking.organisation_id);

    const emailResult = await sendBrandedBookingCancellationEmail({
      to: mainBooker.email,
      customerName: formatCustomerName(mainBooker),
      bookingNumber: booking.booking_number,
      refundDetails: params.refundDetails,
      branding,
      organisationId: booking.organisation_id,
    });

    if (!emailResult.success) {
      console.error('[cancellationEmail] Email send error:', emailResult.error);
      return { success: false, message: 'Kon de email niet versturen' };
    }

    return { success: true, message: `Annuleringsbevestiging gestuurd naar ${mainBooker.email}` };
  } catch (error: unknown) {
    console.error('[cancellationEmail] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden';
    return { success: false, message, error: message };
  }
}
