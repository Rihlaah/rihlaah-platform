'use client';

import {
  type AmendableBooking,
  amendmentBlockReason,
} from '@/lib/booking-amendment/amendment-entry-guard';
import { useAmendmentText } from '@/hooks/useAmendmentText';

interface BookingAmendmentButtonProps {
  booking: AmendableBooking;
  onOpen: () => void;
}

const REASON_ID = 'booking-amend-blocked-reason';

/** Card #646 §1: "Boeking wijzigen", disabled with the reason when the booking cannot change. */
export default function BookingAmendmentButton({ booking, onOpen }: BookingAmendmentButtonProps) {
  const text = useAmendmentText();
  const reason = amendmentBlockReason(booking, undefined, text);
  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={onOpen}
        disabled={reason !== null}
        aria-describedby={reason ? REASON_ID : undefined}
        data-testid="booking-amend-button"
        className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {text.translate('title')}
      </button>
      {reason && (
        <p
          id={REASON_ID}
          data-testid="booking-amend-blocked"
          className="mt-1 max-w-xs text-sm text-gray-600"
        >
          {reason}
        </p>
      )}
    </div>
  );
}
