'use client';

import { useState } from 'react';

import {
  PAYMENT_CHECKOUT_FALLBACK,
  paymentCheckoutFailureText,
} from '@/lib/services/payment/payment-checkout-error';
import { withFunctionRegion } from '@/lib/supabase/function-region';
import { readJsonBody, requireJsonBody } from '@/lib/utils/read-json-response';

interface PaymentClientProps {
  paymentId: string;
  buttonColor: string;
  // After a payment that did not go through (card #453).
  isRetry?: boolean;
}

async function initiateCheckout(paymentId: string): Promise<string> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!supabaseUrl) {
    throw new Error('Supabase URL niet geconfigureerd');
  }

  const response = await fetch(withFunctionRegion(`${supabaseUrl}/functions/v1/payment-checkout`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payment_id: paymentId }),
  });

  if (!response.ok) {
    throw new Error(paymentCheckoutFailureText(response.status, await readJsonBody(response)));
  }

  const { url } = await requireJsonBody<{ url?: string }>(response, PAYMENT_CHECKOUT_FALLBACK);

  if (!url) {
    throw new Error(PAYMENT_CHECKOUT_FALLBACK);
  }

  return url;
}

function payButtonLabel(isRetry: boolean): string {
  return isRetry ? 'Opnieuw betalen' : 'Betalen';
}

// A fetch that never reached the server throws a TypeError with an English
// browser message ("Failed to fetch"); show Dutch copy for that instead.
function extractErrorMessage(error: unknown): string {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : PAYMENT_CHECKOUT_FALLBACK;
}

export default function PaymentClient({
  paymentId,
  buttonColor,
  isRetry = false,
}: PaymentClientProps) {
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePayNow = async () => {
    setProcessing(true);
    setError(null);

    try {
      const url = await initiateCheckout(paymentId);
      window.location.href = url;
    } catch (err: unknown) {
      setError(extractErrorMessage(err));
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
        {processing ? 'Bezig...' : payButtonLabel(isRetry)}
      </button>
    </>
  );
}
