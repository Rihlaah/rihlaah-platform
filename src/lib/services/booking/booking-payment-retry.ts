// Client-side retry of a failed booking payment from the /booking/cancel
// page (card #270): re-points the booking at the chosen provider, then either
// lands on the cash success page or opens a fresh checkout at the
// organization's payment processor (Stripe or Mollie, card #309).
// Moved verbatim out of CelebrityHolidaysHadjCancelPayment.tsx so every cancel template
// shares one retry flow.

import { bookingResultPathFor } from '@/lib/utils/booking-domain-utils';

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
    const err = await resp.json().catch(() => ({ error: 'Onbekende fout' }));
    throw new Error(err.error || 'Fout bij bijwerken van betaalmethode');
  }
}

export async function startCheckout(bookingId: string, paymentMethod: string): Promise<string> {
  const resp = await fetch(`/api/booking/${bookingId}/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payment_method: paymentMethod }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: 'Onbekende fout' }));
    throw new Error(err.error || 'Fout bij starten van de betaling');
  }
  const { url } = await resp.json();
  if (!url) {
    throw new Error('Geen checkout URL ontvangen');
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
