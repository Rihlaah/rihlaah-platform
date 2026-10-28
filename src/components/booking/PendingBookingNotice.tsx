'use client';

import { useState } from 'react';

import { startCheckout } from '@/lib/services/booking/booking-payment-retry';

// Card #452 (PLAT-129/137): back from the payment page, this device still has
// an unpaid booking for the trip. "Boeking afronden" reopens its checkout (the
// open Stripe session is reused); "Nieuwe boeking starten" cancels it first.
// The booking form underneath stays usable either way.

const NOTICE_TEXT = 'U heeft nog een openstaande boeking voor deze reis.';
const GENERIC_ERROR = 'Er is een fout opgetreden. Probeer het later opnieuw.';

interface PendingBookingNoticeProps {
  bookingId: string;
  paymentMethod: 'full' | 'deposit';
}

async function discardPendingBooking(): Promise<void> {
  const response = await fetch('/api/booking/pending/discard', { method: 'POST' });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || GENERIC_ERROR);
  }
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : GENERIC_ERROR;
}

export default function PendingBookingNotice({
  bookingId,
  paymentMethod,
}: PendingBookingNoticeProps) {
  const [isHidden, setIsHidden] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function runAction(action: () => Promise<void>) {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await action();
    } catch (error) {
      setErrorMessage(errorMessageOf(error));
      setIsBusy(false);
    }
  }

  const finishBooking = () =>
    runAction(async () => {
      window.location.href = await startCheckout(bookingId, paymentMethod);
    });

  const startNewBooking = () =>
    runAction(async () => {
      await discardPendingBooking();
      setIsHidden(true);
    });

  if (isHidden) {
    return null;
  }
  return (
    <PendingBookingNoticeView
      isBusy={isBusy}
      errorMessage={errorMessage}
      onFinishBooking={finishBooking}
      onStartNewBooking={startNewBooking}
    />
  );
}

interface PendingBookingNoticeViewProps {
  isBusy: boolean;
  errorMessage: string | null;
  onFinishBooking: () => void;
  onStartNewBooking: () => void;
}

function PendingBookingNoticeView(props: PendingBookingNoticeViewProps) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4" data-testid="pending-booking-notice">
      <div
        role="status"
        className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-gray-900 shadow-sm"
      >
        <p className="font-medium">{NOTICE_TEXT}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={props.isBusy}
            onClick={props.onFinishBooking}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Boeking afronden
          </button>
          <button
            type="button"
            disabled={props.isBusy}
            onClick={props.onStartNewBooking}
            className="rounded-md border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-gray-900 disabled:opacity-50"
          >
            Nieuwe boeking starten
          </button>
        </div>
        {props.errorMessage && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {props.errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
