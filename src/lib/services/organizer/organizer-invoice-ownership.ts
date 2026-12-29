import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { OrganizerDatabaseError, OrganizerNotFoundError } from './organizer-service-errors';

/** Throws OrganizerNotFoundError unless the booking belongs to the organization. */
export async function assertBookingOfOrganization(bookingId: string, organizationId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id')
    .eq('id', bookingId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error) {
    throw new OrganizerDatabaseError(`Booking query failed: ${error.message}`);
  }
  if (!data) {
    throw new OrganizerNotFoundError('Booking not found or access denied');
  }
}

/** Throws OrganizerNotFoundError unless the invoice belongs to the booking. */
export async function assertInvoiceOfBooking(invoiceId: string, bookingId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('invoices')
    .select('id')
    .eq('id', invoiceId)
    .eq('booking_id', bookingId)
    .maybeSingle();
  if (error) {
    throw new OrganizerDatabaseError(`Invoice query failed: ${error.message}`);
  }
  if (!data) {
    throw new OrganizerNotFoundError('Invoice not found');
  }
}
