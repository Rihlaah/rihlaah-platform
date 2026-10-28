'use client';

import { useEffect, useRef } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

// Rendered only when the server claimed the booking's purchase event
// (rpc_claim_purchase_event, card #480), so a reload or a second visit never
// sends it again. transaction_id is the booking number, value the booking
// total. The sessionStorage key stays as a cheap first check per browser; the
// ref keeps it to one send per mount (trackEvent changes identity on every
// render and drops events until the analytics session id exists).

interface BookingSuccessTrackerProps {
  tripId: string;
  bookingId: string;
  bookingNumber: string;
  totalAmount: number;
  tripSlug: string | null;
  tripName: string;
}

function claimBrowserDedupe(bookingId: string): boolean {
  const dedupKey = `purchase-sent-${bookingId}`;
  try {
    if (sessionStorage.getItem(dedupKey)) {
      return false;
    }
    sessionStorage.setItem(dedupKey, '1');
  } catch {
    // Storage unavailable (private mode): the server claim already guards it.
  }
  return true;
}

function fireGaPurchase(props: BookingSuccessTrackerProps): void {
  trackGaEvent('purchase', {
    transaction_id: props.bookingNumber,
    currency: 'EUR',
    value: props.totalAmount,
    items: [{ item_id: props.tripSlug || props.tripId, item_name: props.tripName }],
  });
}

export default function BookingSuccessTracker(props: BookingSuccessTrackerProps) {
  const { trackEvent, sessionId } = useBookingAnalytics(props.tripId);
  const sentRef = useRef(false);

  useEffect(() => {
    if (sentRef.current || !sessionId || !claimBrowserDedupe(props.bookingId)) {
      return;
    }
    sentRef.current = true;
    trackEvent('purchase_completed', {
      timestamp: new Date().toISOString(),
      transaction_id: props.bookingNumber,
      value: props.totalAmount,
      currency: 'EUR',
    }).catch(() => {});
    fireGaPurchase(props);
  }, [props, sessionId, trackEvent]);

  return null;
}
