'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { bookingResultPathFor } from '@/lib/utils/booking-domain-utils';
import { ErrorToast } from '@/components/ui/ErrorToast';

import { listEnabledMethods, PaymentMethodRow } from './DemoTravelPayment';
import { DT_CHECKOUT_CARD_CLASS, DT_CHECKOUT_CARD_SHADOW, DT_COLORS } from './DemoTravelTheme';

import type { PaymentProviders } from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

export interface DemoTravelCancelPaymentProps {
  bookingId: string;
  orgSlug: string;
  paymentProviders: PaymentProviders;
  selectedProvider: string;
  setSelectedProvider: (value: string) => void;
  paymentMethod: string;
  canRetry: boolean;
  returnLink: string;
}

// Keeps the radio selection on an actually-offered method: seeds a default
// when nothing is selected yet, or the booking's original provider was later
// disabled by the organization.
function useSelectionDefault(
  methods: ReturnType<typeof listEnabledMethods>,
  selectedProvider: string,
  setSelectedProvider: (value: string) => void,
) {
  useEffect(() => {
    const stillOffered = methods.some((method) => method.value === selectedProvider);
    if (!stillOffered && methods[0]) {
      setSelectedProvider(methods[0].value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when the offered methods change
  }, [methods]);
}

async function patchPaymentProvider(bookingId: string, provider: string): Promise<void> {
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

async function startStripeCheckout(bookingId: string, paymentMethod: string): Promise<string> {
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

function cashSuccessUrl(bookingId: string, orgSlug: string): string {
  const path = bookingResultPathFor({
    host: window.location.hostname,
    orgSlug,
    page: 'success',
  });
  return `${path}?booking_id=${bookingId}&method=cash`;
}

async function retryPayment(props: DemoTravelCancelPaymentProps): Promise<void> {
  await patchPaymentProvider(props.bookingId, props.selectedProvider);

  if (props.selectedProvider === 'cash') {
    window.location.href = cashSuccessUrl(props.bookingId, props.orgSlug);
    return;
  }

  const url = await startStripeCheckout(props.bookingId, props.paymentMethod);
  window.location.href = url;
}

function PrivacyNotice() {
  return (
    <p
      className="mt-[35px] text-[16px] leading-[21px] tracking-[-0.36px]"
      style={{ color: DT_COLORS.dark }}
    >
      Je persoonlijke gegevens worden gebruikt om je bestelling te verwerken, je ervaring op deze
      website te ondersteunen en voor andere doeleinden zoals beschreven in ons privacybeleid.
    </p>
  );
}

function RetryButton({
  isSubmitting,
  disabled,
  onRetry,
}: {
  isSubmitting: boolean;
  disabled: boolean;
  onRetry: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onRetry}
      disabled={disabled}
      className={`mt-6 flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] text-[18px] leading-[18px] font-medium tracking-[0.18px] text-white transition-transform duration-200 hover:-translate-y-0.5 ${
        disabled ? 'cursor-not-allowed opacity-50 hover:translate-y-0' : ''
      }`}
      style={{ backgroundColor: DT_COLORS.gold }}
    >
      {isSubmitting && <Loader2 className="h-5 w-5 animate-spin" />}
      {isSubmitting ? 'Verwerken...' : 'Betaal voor bestelling'}
    </button>
  );
}

function UnavailableRetryPanel({ returnLink }: { returnLink: string }) {
  return (
    <section className={DT_CHECKOUT_CARD_CLASS} style={{ boxShadow: DT_CHECKOUT_CARD_SHADOW }}>
      <p className="text-[16px] leading-[24px]" style={{ color: DT_COLORS.dark }}>
        Deze boeking kan niet meer opnieuw betaald worden. Neem contact met ons op als je denkt dat
        dit niet klopt.
      </p>
      <Link
        href={returnLink}
        className="mt-6 flex h-[54px] w-full items-center justify-center rounded-[18px] text-[18px] leading-[18px] font-medium text-white transition-transform duration-200 hover:-translate-y-0.5"
        style={{ backgroundColor: DT_COLORS.gold }}
      >
        Terug naar reisinformatie
      </Link>
    </section>
  );
}

// Right white card of the booking-failed page (card #270): the payment
// method radio list, privacy notice and "Betaal voor bestelling" button.
// Falls back to a plain return link when the booking is no longer retryable
// (already paid elsewhere, cancelled, or marked failed by the Stripe
// webhook) — mirrors DemoTravelPayment.tsx's method list and row styling so
// both screens render identically.
export default function DemoTravelCancelPayment(props: DemoTravelCancelPaymentProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const methods = listEnabledMethods(props.paymentProviders);
  useSelectionDefault(methods, props.selectedProvider, props.setSelectedProvider);

  if (!props.canRetry) {
    return <UnavailableRetryPanel returnLink={props.returnLink} />;
  }

  async function handleRetry() {
    setIsSubmitting(true);
    try {
      await retryPayment(props);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Er is een fout opgetreden';
      toast.custom(() => <ErrorToast message={message} />, { duration: 4000 });
      setIsSubmitting(false);
    }
  }

  return (
    <section className={DT_CHECKOUT_CARD_CLASS} style={{ boxShadow: DT_CHECKOUT_CARD_SHADOW }}>
      <div>
        {methods.map((method) => (
          <PaymentMethodRow
            key={method.value}
            method={method}
            checked={props.selectedProvider === method.value}
            onSelect={() => props.setSelectedProvider(method.value)}
          />
        ))}
      </div>
      <PrivacyNotice />
      <RetryButton
        isSubmitting={isSubmitting}
        disabled={!props.selectedProvider || isSubmitting}
        onRetry={handleRetry}
      />
    </section>
  );
}
