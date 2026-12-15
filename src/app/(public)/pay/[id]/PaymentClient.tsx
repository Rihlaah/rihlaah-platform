'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { APP_LOCALE_HEADER } from '@/lib/i18n/locale-cookie';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';
import { paymentCheckoutFailureText } from '@/lib/services/payment/payment-checkout-error';
import { withFunctionRegion } from '@/lib/supabase/function-region';
import { readJsonBody, requireJsonBody } from '@/lib/utils/read-json-response';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { Translate } from '@/lib/i18n/translate';

interface PaymentClientProps {
  paymentId: string;
  buttonColor: string;
  // After a payment that did not go through (card #453).
  isRetry?: boolean;
}

// Card #703: the page's language travels to the edge function (x-app-locale),
// whose refusal text then follows it. `translate` reads `public.pay`.
interface CheckoutLanguage {
  locale: EnabledLocale;
  translate: Translate;
}

async function initiateCheckout(paymentId: string, language: CheckoutLanguage): Promise<string> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const { translate } = language;

  if (!supabaseUrl) {
    throw new Error(translate('notConfigured'));
  }

  const response = await fetch(withFunctionRegion(`${supabaseUrl}/functions/v1/payment-checkout`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [APP_LOCALE_HEADER]: language.locale },
    body: JSON.stringify({ payment_id: paymentId }),
  });

  if (!response.ok) {
    const refusal = await readJsonBody(response);
    throw new Error(
      paymentCheckoutFailureText(response.status, refusal, (key) => translate(`errors.${key}`)),
    );
  }

  const fallback = translate('errors.fallback');
  const { url } = await requireJsonBody<{ url?: string }>(response, fallback);

  if (!url) {
    throw new Error(fallback);
  }

  return url;
}

// A fetch that never reached the server throws a TypeError with an English
// browser message ("Failed to fetch"); show the page's own copy for that.
function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && !(error instanceof TypeError) ? error.message : fallback;
}

export default function PaymentClient({
  paymentId,
  buttonColor,
  isRetry = false,
}: PaymentClientProps) {
  const translate = useTranslations('public.pay');
  const locale = useAppLocale();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePayNow = async () => {
    setProcessing(true);
    setError(null);

    try {
      const url = await initiateCheckout(paymentId, { locale, translate });
      window.location.href = url;
    } catch (err: unknown) {
      setError(extractErrorMessage(err, translate('errors.fallback')));
      setProcessing(false);
    }
  };

  return (
    <>
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <button
        onClick={handlePayNow}
        disabled={processing}
        className="w-full rounded-xl px-6 py-4 text-lg font-bold text-white transition-colors hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
        style={{ backgroundColor: buttonColor }}
      >
        {processing ? translate('processing') : translate(isRetry ? 'payAgain' : 'pay')}
      </button>
    </>
  );
}
