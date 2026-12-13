import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedRefundNoticeEmail } from '@/lib/email';
import {
  InternalEmailError,
  InternalValidationError,
} from '@/lib/services/internal/internal-service-errors';

import { fetchBookingForMail, resolveCurrentMainBooker } from './amendment-mail-recipient';

import type { RefundNoticeInput } from './amendment-mail-input';

/** Tells the current main booker that a refund was started (online and/or cash). */
export async function sendRefundNoticeEmail(
  input: RefundNoticeInput,
): Promise<{ message: string }> {
  if (input.onlineAmount + input.cashAmount <= 0) {
    throw new InternalValidationError('Er is geen terugbetaling om te melden');
  }
  const booking = await fetchBookingForMail(input.bookingId);
  const recipient = resolveCurrentMainBooker(booking);
  const { branding } = await getOrganizationBranding(booking.organization_id);

  const result = await sendBrandedRefundNoticeEmail({
    to: recipient.email,
    customerName: recipient.customerName,
    bookingId: booking.id,
    bookingNumber: booking.booking_number,
    onlineAmount: input.onlineAmount,
    cashAmount: input.cashAmount,
    branding,
    organizationId: booking.organization_id,
  });
  if (!result.success || result.data?.error) {
    throw new InternalEmailError('Kon de e-mail niet versturen', result.error);
  }
  return { message: `Terugbetalingsmail gestuurd naar ${recipient.email}` };
}
