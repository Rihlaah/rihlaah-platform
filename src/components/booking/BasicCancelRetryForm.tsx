'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { PaymentRetryError, retryPayment } from '@/lib/services/booking/booking-payment-retry';
import {
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  isOnlineEnabled,
  type PaymentProviders,
} from '@/lib/utils/payment-provider-enablement';
import { ErrorToast } from '@/components/ui/ErrorToast';
import { useMoney } from '@/hooks/useMoney';

import { PaymentMethodsList } from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

export interface BasicCancelRetryFormProps {
  bookingId: string;
  orgSlug: string;
  paymentProviders: PaymentProviders;
  initialProvider: string;
  paymentMethod: string;
  amountDue: number;
  buttonColor: string | null;
}

function listEnabledProviderValues(providers: PaymentProviders): string[] {
  const offered: Array<[string, boolean]> = [
    ['online', isOnlineEnabled(providers)],
    ['ideal', isIdealEnabled(providers)],
    ['bancontact', isBancontactEnabled(providers)],
    ['creditcard', isCreditCardEnabled(providers)],
    ['cash', isCashEnabled(providers)],
  ];
  return offered.filter(([, isEnabled]) => isEnabled).map(([value]) => value);
}

// Keeps the preselected method on one the organization still offers; the
// booking's original provider may have been disabled since.
export function pickInitialProvider(providers: PaymentProviders, initialProvider: string): string {
  const offered = listEnabledProviderValues(providers);
  return offered.includes(initialProvider) ? initialProvider : (offered[0] ?? '');
}

function RetryButton(props: {
  isSubmitting: boolean;
  disabled: boolean;
  buttonColor: string | null;
  onRetry: () => void;
}) {
  const translate = useTranslations('public.retry');
  return (
    <button
      type="button"
      onClick={props.onRetry}
      disabled={props.disabled}
      className={`mt-6 flex w-full items-center justify-center gap-2 rounded-xl py-4 text-xl font-bold text-white shadow-lg transition-all active:scale-[0.99] ${
        props.disabled ? 'cursor-not-allowed opacity-50' : ''
      }`}
      style={{ backgroundColor: props.buttonColor || '#000' }}
    >
      {props.isSubmitting && <Loader2 className="h-5 w-5 animate-spin" />}
      {props.isSubmitting ? translate('submitting') : translate('payAgain')}
    </button>
  );
}

// A failure with a server text shows that text (already in the visitor's
// language); one without a text shows the matching catalog sentence.
function retryErrorMessage(error: unknown, clientErrors: (key: string) => string): string {
  if (error instanceof PaymentRetryError) {
    return clientErrors(error.code);
  }
  return error instanceof Error ? error.message : clientErrors('generic');
}

// Retry form of the basic-template /booking/cancel page (card #309): same
// payment-method list as the booking page, same retry flow as the
// celebrity-holidays-hadj template (retryPayment re-points the booking, starts a new
// checkout at Stripe or Mollie).
export default function BasicCancelRetryForm(props: BasicCancelRetryFormProps) {
  const translate = useTranslations('public.retry');
  const clientErrors = useTranslations('public.clientErrors');
  const money = useMoney();
  const [selectedProvider, setSelectedProvider] = useState(
    pickInitialProvider(props.paymentProviders, props.initialProvider),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleRetry() {
    setIsSubmitting(true);
    try {
      await retryPayment({ ...props, selectedProvider });
    } catch (error: unknown) {
      const message = retryErrorMessage(error, clientErrors);
      toast.custom(() => <ErrorToast message={message} />, { duration: 4000 });
      setIsSubmitting(false);
    }
  }

  return (
    <section className="mb-8 rounded-2xl border border-gray-100 bg-white p-8 text-start shadow-sm">
      <h2 className="mb-2 text-xl font-bold text-gray-900">{translate('title')}</h2>
      <p className="mb-6 text-gray-600">
        {translate('amountDue', { amount: money(props.amountDue) })}
      </p>
      <PaymentMethodsList
        paymentProviders={props.paymentProviders}
        paymentProvider={selectedProvider}
        onSelect={setSelectedProvider}
        buttonColor={props.buttonColor}
      />
      <RetryButton
        isSubmitting={isSubmitting}
        disabled={!selectedProvider || isSubmitting}
        buttonColor={props.buttonColor}
        onRetry={handleRetry}
      />
    </section>
  );
}
