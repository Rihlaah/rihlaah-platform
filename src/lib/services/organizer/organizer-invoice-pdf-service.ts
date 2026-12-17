import 'server-only';

import {
  type RenderedInvoicePdf,
  renderInvoicePdf,
} from '@/lib/services/invoice/render-invoice-pdf';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { authenticateOrganizer } from './organizer-auth';
import {
  OrganizerDatabaseError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from './organizer-service-errors';

interface InvoicePdfInput {
  bookingId: string;
  invoiceId: string;
  authHeader: string | null;
  organizationId?: string | null;
}

async function assertBookingOfOrganization(bookingId: string, organizationId: string) {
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

async function assertInvoiceOfBooking(invoiceId: string, bookingId: string) {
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

/**
 * Card #650: the invoice or credit note PDF an organizer downloads or prints
 * from the invoice page — the same server-rendered file the mails attach.
 * Only for an invoice of a booking of the caller's own organization.
 */
export async function getOrganizerInvoicePdf(input: InvoicePdfInput): Promise<RenderedInvoicePdf> {
  if (!input.bookingId || !input.invoiceId) {
    throw new OrganizerValidationError('Booking ID and invoice ID are required');
  }
  const { organizationId } = await authenticateOrganizer(input.authHeader, input.organizationId);
  await assertBookingOfOrganization(input.bookingId, organizationId);
  await assertInvoiceOfBooking(input.invoiceId, input.bookingId);
  return renderInvoicePdf(input.invoiceId);
}
