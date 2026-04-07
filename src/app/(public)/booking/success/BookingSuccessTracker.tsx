'use client';

import { useEffect } from 'react';

import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

interface BookingSuccessTrackerProps {
  tripId: string;
}

export default function BookingSuccessTracker({ tripId }: BookingSuccessTrackerProps) {
  const { trackEvent } = useBookingAnalytics(tripId);

  useEffect(() => {
    if (tripId) {
      trackEvent('purchase_completed', {
        timestamp: new Date().toISOString(),
      }).catch(() => {});
    }
  }, [tripId, trackEvent]);

  return null;
}
