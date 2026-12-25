import { revalidatePath } from 'next/cache';

import { dutchText } from '@/lib/i18n/dutch-text';
import { sendBookingConfirmation } from '@/lib/services/internal/internal-booking-confirmation-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { findMainBooker } from './main-booker-resolver';

import type { BookingEmailResult, BookingPilgrim } from './booking-types';
import type { Translate } from '@/lib/i18n/translate';

const TOKEN_VALIDITY_DAYS = 14;

interface BookingWithPilgrims {
  id: string;
  booking_number: string;
  organization_id: string;
  total_amount: number;
  deposit_amount: number;
  payment_status: string;
  trip: unknown;
  booking_pilgrims: BookingPilgrim[] | null;
}

async function fetchBookingForCompletion(bookingId: string): Promise<BookingWithPilgrims | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, organization_id, total_amount, deposit_amount,
       payment_status, trip:trips!left(id, trip_name, start_date, end_date),
       booking_pilgrims(id, first_name, last_name, email, type)`,
    )
    .eq('id', bookingId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as unknown as BookingWithPilgrims;
}

async function isTokenAlreadyUsed(bookingId: string): Promise<boolean> {
  const { data } = await getSupabaseAdmin()
    .from('booking_completion_tokens')
    .select('id, used_at')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  return Boolean(data?.used_at);
}

async function createCompletionToken(bookingId: string): Promise<string | null> {
  const token = crypto.randomUUID();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + TOKEN_VALIDITY_DAYS);

  const { error } = await getSupabaseAdmin().from('booking_completion_tokens').insert({
    booking_id: bookingId,
    token,
    expires_at: expiresAt.toISOString(),
  });

  if (error) {
    return null;
  }
  return token;
}

async function sendCompletionEmailViaService(params: {
  bookingId: string;
  token: string;
  organizationId: string;
}): Promise<boolean> {
  try {
    await sendBookingConfirmation(params);
    return true;
  } catch {
    return false;
  }
}

/** Card #818: only an organizer of the booking's company (or an admin acting for it). */
async function callerOrganizes(organizationId: string): Promise<boolean> {
  try {
    await assertOrgMembership(organizationId);
    return true;
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return false;
    }
    throw error;
  }
}

/** Reachable as a server action by anyone: a booking of another company answers like an unknown one. */
async function fetchOwnBooking(bookingId: string): Promise<BookingWithPilgrims | null> {
  const booking = await fetchBookingForCompletion(bookingId);
  return booking && (await callerOrganizes(booking.organization_id)) ? booking : null;
}

export async function resendBookingCompletionEmail(
  bookingId: string,
  translate: Translate = dutchText('bookings.actions'),
): Promise<BookingEmailResult> {
  try {
    const booking = await fetchOwnBooking(bookingId);
    if (!booking) {
      return { success: false, message: translate('bookingNotFound') };
    }

    if (await isTokenAlreadyUsed(bookingId)) {
      return {
        success: false,
        message: translate('formAlreadyFilledIn'),
      };
    }

    const mainBooker = findMainBooker(booking.booking_pilgrims);
    if (!mainBooker?.email) {
      return { success: false, message: translate('noMainBookerEmail') };
    }

    const token = await createCompletionToken(bookingId);
    if (!token) {
      return { success: false, message: translate('tokenFailed') };
    }

    const sent = await sendCompletionEmailViaService({
      bookingId: booking.id,
      token,
      organizationId: booking.organization_id,
    });

    if (!sent) {
      return { success: false, message: translate('emailFailed') };
    }

    revalidatePath(`/dashboard/organisator/boekingen/${bookingId}`);
    return { success: true, message: translate('confirmationSent', { email: mainBooker.email }) };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : translate('unexpected');
    return { success: false, message, error: message };
  }
}
