// Client-side retry of a failed booking payment from the /booking/cancel
// page (card #270): re-points the booking at the chosen provider, then either
// lands on the cash success page or opens a fresh checkout at the
// organization's payment processor (Stripe or Mollie, card #309).
// Moved verbatim out of CelebrityHolidaysHadjCancelPayment.tsx so every cancel template
// shares one retry flow.

import { dutchText } from '@/lib/i18n/dutch-text';
import { bookingResultPathFor } from '@/lib/utils/booking-domain-utils';

// Card #703: the server answers a failed call in the visitor's language. When
// it sent no text, the error carries a code, so a default-template page can
// show its own language; the message stays Dutch for the custom templates.
export type PaymentRetryErrorCode =
  'unknown' | 'updatePaymentMethod' | 'startPayment' | 'noCheckoutUrl';

const dutchErrors = dutchText('public.clientErrors');

export class PaymentRetryError extends Error {
  constructor(readonly code: PaymentRetryErrorCode) {
    super(dutchErrors(code));
  }
}

async function failureOf(resp: Response, missingTextCode: PaymentRetryErrorCode): Promise<Error> {
  const body = await resp.json().catch(() => null);
  if (!body) {
    return new PaymentRetryError('unknown');
  }
  return body.error ? new Error(body.error) : new PaymentRetryError(missingTextCode);
}

export interface PaymentRetryRequest {
  bookingId: string;
  orgSlug: string;
  selectedProvider: string;
  paymentMethod: string;
}

export async function patchPaymentProvider(bookingId: string, provider: string): Promise<void> {
  const resp = await fetch(`/api/booking/${bookingId}/payment-method`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payment_provider: provider }),
  });
  if (!resp.ok) {
    throw await failureOf(resp, 'updatePaymentMethod');
  }
}

export async function startCheckout(bookingId: string, paymentMethod: string): Promise<string> {
  const resp = await fetch(`/api/booking/${bookingId}/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payment_method: paymentMethod }),
  });
  if (!resp.ok) {
    throw await failureOf(resp, 'startPayment');
  }
  const { url } = await resp.json();
  if (!url) {
    throw new PaymentRetryError('noCheckoutUrl');
  }
  return url;
}

export function cashSuccessUrl(bookingId: string, orgSlug: string): string {
  const path = bookingResultPathFor({
    host: window.location.hostname,
    orgSlug,
    page: 'success',
  });
  return `${path}?booking_id=${bookingId}&method=cash`;
}

export async function retryPayment(props: PaymentRetryRequest): Promise<void> {
  await patchPaymentProvider(props.bookingId, props.selectedProvider);

  if (props.selectedProvider === 'cash') {
    window.location.href = cashSuccessUrl(props.bookingId, props.orgSlug);
    return;
  }

  const url = await startCheckout(props.bookingId, props.paymentMethod);
  window.location.href = url;
}
