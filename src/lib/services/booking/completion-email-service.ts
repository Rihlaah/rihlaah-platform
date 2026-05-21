import { revalidatePath } from 'next/cache';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { findMainBooker } from './main-booker-resolver';

import type { BookingEmailResult, BookingPilgrim } from './booking-types';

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
    console.error('[completionEmail] Booking fetch error:', error);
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
    console.error('[completionEmail] Token creation error:', error);
    return null;
  }
  return token;
}

function getAdminSecret(): string {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) {
    throw new Error('ADMIN_SECRET environment variable is not configured');
  }
  return secret;
}

async function sendCompletionEmailViaApi(params: {
  bookingId: string;
  token: string;
  organizationId: string;
}): Promise<boolean> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const response = await fetch(`${siteUrl}/api/internal/send-booking-confirmation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-secret': getAdminSecret(),
      ...(bypassSecret ? { 'x-vercel-protection-bypass': bypassSecret } : {}),
    },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    console.error('[completionEmail] Email API error:', errorData);
    return false;
  }
  return true;
}

export async function resendBookingCompletionEmail(bookingId: string): Promise<BookingEmailResult> {
  try {
    const booking = await fetchBookingForCompletion(bookingId);
    if (!booking) {
      return { success: false, message: 'Boeking niet gevonden' };
    }

    if (await isTokenAlreadyUsed(bookingId)) {
      return {
        success: false,
        message: 'De pelgrim heeft het formulier al ingevuld. Een nieuwe email is niet nodig.',
      };
    }

    const mainBooker = findMainBooker(booking.booking_pilgrims);
    if (!mainBooker?.email) {
      return { success: false, message: 'Geen e-mailadres gevonden voor de hoofdboeker' };
    }

    const token = await createCompletionToken(bookingId);
    if (!token) {
      return { success: false, message: 'Kon geen nieuwe token aanmaken' };
    }

    const sent = await sendCompletionEmailViaApi({
      bookingId: booking.id,
      token,
      organizationId: booking.organization_id,
    });

    if (!sent) {
      return { success: false, message: 'Kon de email niet versturen' };
    }

    revalidatePath(`/dashboard/organisator/boekingen/${bookingId}`);
    return { success: true, message: `Boekingsbevestiging gestuurd naar ${mainBooker.email}` };
  } catch (error: unknown) {
    console.error('[completionEmail] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden';
    return { success: false, message, error: message };
  }
}
