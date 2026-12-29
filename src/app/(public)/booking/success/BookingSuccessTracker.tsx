'use client';

import { useEffect, useRef } from 'react';

import { buildGaPurchase, buildMetaPurchase } from '@/lib/analytics/booking-event-payloads';
import { tripItemCategories } from '@/lib/analytics/booking-event-values';
import { checkoutPageParams, readCheckoutPage } from '@/lib/analytics/checkout-page';
import { trackGaEvent } from '@/lib/analytics/ga';
import { trackMetaEvent } from '@/lib/analytics/meta';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

import type { TripTextItem } from '@/lib/booking-settings/trip-text-items';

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
  tripStartDate: string | null;
  paymentMethod: string | null;
  depositAmount: number | null;
  tripTexts?: TripTextItem[];
  checkoutUrl?: string;
  checkoutPath?: string;
  checkoutTitle?: string;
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
    ...tripItemCategories(props.tripStartDate, props.tripTexts),
  };
  const purchase = {
    orderId: props.bookingNumber,
    amount: props.totalAmount,
  };
  const fallback = {
    href:
      props.checkoutUrl ??
      new URL(
        props.checkoutPath ?? `/book/${props.tripSlug || props.tripId}`,
        window.location.origin,
      ).href,
    title: props.checkoutTitle ?? props.tripName,
  };
  const page = readCheckoutPage(props.bookingId, props.tripId, fallback);
  const pageParams = checkoutPageParams(page);
  trackGaEvent('purchase', { ...buildGaPurchase(trip, purchase), ...pageParams });
  trackMetaEvent('Purchase', {
    ...buildMetaPurchase(trip, purchase),
    page_title: pageParams.page_title,
    event_url: pageParams.event_url,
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
    fireAnalyticsPurchase(props);
  }, [props, sessionId, trackEvent]);

  return null;
}
