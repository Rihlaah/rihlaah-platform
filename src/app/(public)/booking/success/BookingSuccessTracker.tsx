'use client';

import { useEffect } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

interface BookingSuccessTrackerProps {
  tripId: string;
  bookingId: string;
  totalAmount: number;
  tripSlug: string | null;
  tripName: string;
}

interface FireGaPurchaseParams {
  bookingId: string;
  totalAmount: number;
  itemId: string;
  itemName: string;
}

// Fires the GA4 purchase event, mirroring the demo site's PurchaseTracker.
// sessionStorage guards against a page refresh double-firing it.
function fireGaPurchaseOnce(params: FireGaPurchaseParams): void {
  const dedupKey = `ga-purchase-${params.bookingId}`;
  try {
    if (sessionStorage.getItem(dedupKey)) {
      return;
    }
    sessionStorage.setItem(dedupKey, '1');
  } catch {
    // Storage unavailable (private mode) — fire anyway.
  }
  trackGaEvent('purchase', {
    transaction_id: params.bookingId,
    currency: 'EUR',
    value: params.totalAmount,
    items: [{ item_id: params.itemId, item_name: params.itemName }],
  });
}

export default function BookingSuccessTracker({
  tripId,
  bookingId,
  totalAmount,
  tripSlug,
  tripName,
}: BookingSuccessTrackerProps) {
  const { trackEvent } = useBookingAnalytics(tripId);

  useEffect(() => {
    if (tripId) {
      trackEvent('purchase_completed', {
        timestamp: new Date().toISOString(),
      }).catch(() => {});
    }
  }, [tripId, trackEvent]);

  const itemId = tripSlug || tripId;

  useEffect(() => {
    if (bookingId) {
      fireGaPurchaseOnce({ bookingId, totalAmount, itemId, itemName: tripName });
    }
  }, [bookingId, totalAmount, itemId, tripName]);

  return null;
}
