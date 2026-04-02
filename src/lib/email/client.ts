'use server';

import { Resend } from 'resend';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

export const resend = new Resend(process.env.RESEND_API_KEY);

interface LogEmailToDBParams {
  bookingId?: string | null;
  bookingNumber?: string | null;
  email: string;
  subject: string;
  category: string;
  organisationId?: string | null;
}

async function resolveBookingId(
  bookingNumber: string,
): Promise<{ bookingId: string | null; organisationId: string | null }> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data: booking, error } = await supabaseAdmin
    .from('bookings')
    .select('id, organisatie_id')
    .eq('booking_number', bookingNumber)
    .single();

  if (error || !booking) {
    return { bookingId: null, organisationId: null };
  }

  return {
    bookingId: booking.id,
    organisationId: booking.organisatie_id || null,
  };
}

async function resolveOrganisationId(bookingId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data: booking, error } = await supabaseAdmin
    .from('bookings')
    .select('organisatie_id')
    .eq('id', bookingId)
    .single();

  if (error || !booking?.organisatie_id) {
    return null;
  }

  return booking.organisatie_id;
}

/**
 * Safely logs an email to the mail_logs table.
 * Non-blocking — will not throw errors.
 */
export async function logEmailToDB({
  bookingId,
  bookingNumber,
  email,
  subject,
  category,
  organisationId,
}: LogEmailToDBParams): Promise<void> {
  try {
    let finalBookingId: string | null = bookingId || null;
    let finalOrganisationId: string | null = organisationId || null;

    if (!finalBookingId && bookingNumber) {
      const resolved = await resolveBookingId(bookingNumber);
      finalBookingId = resolved.bookingId;
      if (!finalOrganisationId) {
        finalOrganisationId = resolved.organisationId;
      }
    }

    if (!finalOrganisationId && finalBookingId) {
      finalOrganisationId = await resolveOrganisationId(finalBookingId);
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { error: insertError } = await supabaseAdmin.from('mail_logs').insert({
      booking_id: finalBookingId,
      organisation_id: finalOrganisationId,
      recipient_email: email,
      subject,
      category,
    });

    if (insertError) {
      console.error('[logEmailToDB] Failed to log email:', insertError);
    }
  } catch (error) {
    console.error('[logEmailToDB] Unexpected error while logging email:', error);
  }
}
