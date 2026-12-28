import 'server-only';

import {
  type RenderedInvoicePdf,
  renderInvoicePdf,
} from '@/lib/services/invoice/render-invoice-pdf';

import { authenticateOrganizer } from './organizer-auth';
import { assertBookingOfOrganization, assertInvoiceOfBooking } from './organizer-invoice-ownership';
import { OrganizerValidationError } from './organizer-service-errors';

interface InvoicePdfInput {
  bookingId: string;
  invoiceId: string;
  authHeader: string | null;
  organizationId?: string | null;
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
