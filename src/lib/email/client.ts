import { Resend } from 'resend';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

export const resend = new Resend(process.env.RESEND_API_KEY);

interface LogEmailToDBParams {
  bookingId?: string | null;
  bookingNumber?: string | null;
  email: string;
  subject: string;
  category: string;
  organizationId?: string | null;
}

async function resolveBookingId(
  bookingNumber: string,
): Promise<{ bookingId: string | null; organizationId: string | null }> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data: booking, error } = await supabaseAdmin
    .from('bookings')
    .select('id, organization_id')
    .eq('booking_number', bookingNumber)
    .single();

  if (error || !booking) {
    return { bookingId: null, organizationId: null };
  }

  return {
    bookingId: booking.id,
    organizationId: booking.organization_id || null,
  };
}

async function resolveOrganizationId(bookingId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data: booking, error } = await supabaseAdmin
    .from('bookings')
    .select('organization_id')
    .eq('id', bookingId)
    .single();

  if (error || !booking?.organization_id) {
    return null;
  }

  return booking.organization_id;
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
  organizationId,
}: LogEmailToDBParams): Promise<void> {
  try {
    let finalBookingId: string | null = bookingId || null;
    let finalOrganizationId: string | null = organizationId || null;

    if (!finalBookingId && bookingNumber) {
      const resolved = await resolveBookingId(bookingNumber);
      finalBookingId = resolved.bookingId;
      if (!finalOrganizationId) {
        finalOrganizationId = resolved.organizationId;
      }
    }

    if (!finalOrganizationId && finalBookingId) {
      finalOrganizationId = await resolveOrganizationId(finalBookingId);
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { error: insertError } = await supabaseAdmin.from('mail_logs').insert({
      booking_id: finalBookingId,
      organization_id: finalOrganizationId,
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
