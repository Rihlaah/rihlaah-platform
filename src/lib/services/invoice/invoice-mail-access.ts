import 'server-only';

import {
  canAccessOrganization,
  getAuthenticatedOrganizer,
} from '@/lib/services/discount/organizer-auth';
import {
  assertBookingOfOrganization,
  assertInvoiceOfBooking,
} from '@/lib/services/organizer/organizer-invoice-ownership';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

export interface InvoiceMailTarget {
  bookingId: string;
  invoiceId: string;
  organizationId: string | null | undefined;
}

async function isOrganizerOf(organizationId: string): Promise<boolean> {
  const organizer = await getAuthenticatedOrganizer(organizationId);
  return organizer !== null && canAccessOrganization(organizer, organizationId);
}

async function isInvoiceOfOrganization(target: InvoiceMailTarget, organizationId: string) {
  try {
    await assertBookingOfOrganization(target.bookingId, organizationId);
    await assertInvoiceOfBooking(target.invoiceId, target.bookingId);
    return true;
  } catch (error: unknown) {
    if (error instanceof OrganizerNotFoundError) {
      return false;
    }
    throw error;
  }
}

/**
 * Card #650: whether the signed-in caller (cookie session) may mail this
 * invoice — an organizer of the booking's organization, or an admin acting
 * through a grant for it (card #281), and the invoice belongs to the booking.
 */
export async function mayMailInvoice(target: InvoiceMailTarget): Promise<boolean> {
  const { organizationId } = target;
  if (!target.bookingId || !target.invoiceId || !organizationId) {
    return false;
  }
  if (!(await isOrganizerOf(organizationId))) {
    return false;
  }
  return isInvoiceOfOrganization(target, organizationId);
}
