'use client';

import { useEffect, useRef } from 'react';

import { buildGaPurchase, buildMetaPurchase } from '@/lib/analytics/booking-event-payloads';
import { amountPaidNow, tripItemCategory } from '@/lib/analytics/booking-event-values';
import { trackGaEvent } from '@/lib/analytics/ga';
import { trackMetaEvent } from '@/lib/analytics/meta';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

// Rendered only when the server claimed the booking's purchase event
// (rpc_claim_purchase_event, card #480), so a reload or a second visit never
// sends it again. transaction_id is the booking number, value the booking
// total (internal purchase_completed); the GA4 purchase and Meta Purchase carry
// the amount paid now (deposit for deposit bookings). The sessionStorage key stays as a cheap first check per browser; the
// ref keeps it to one send per mount (trackEvent changes identity on every
// render and drops events until the analytics session id exists).

interface BookingSuccessTrackerProps {
  tripId: string;
  bookingId: string;
  bookingNumber: string;
  totalAmount: number;
  tripSlug: string | null;
  tripName: string;
  tripStartDate: string | null;
  paymentMethod: string | null;
  depositAmount: number | null;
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

// Fires the GA4 purchase and the Meta Purchase from the same claimed path, so
// a reload never re-sends either.
function fireAnalyticsPurchase(props: BookingSuccessTrackerProps): void {
  const trip = {
    id: props.tripSlug || props.tripId,
    name: props.tripName,
    category: tripItemCategory(props.tripStartDate),
  };
  const purchase = {
    orderId: props.bookingNumber,
    amount: amountPaidNow({
      paymentMethod: props.paymentMethod,
      depositAmount: props.depositAmount,
      totalAmount: props.totalAmount,
    }),
  };
  trackGaEvent('purchase', buildGaPurchase(trip, purchase));
  trackMetaEvent('Purchase', buildMetaPurchase(trip, purchase));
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
    fireAnalyticsPurchase(props);
  }, [props, sessionId, trackEvent]);

  return null;
}
