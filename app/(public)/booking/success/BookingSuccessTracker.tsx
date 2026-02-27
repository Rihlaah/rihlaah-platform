'use client';

import { useEffect } from 'react';

import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

interface BookingSuccessTrackerProps {
  tripId: string;
}

/**
 * Client component to track purchase_completed event on success page
 */
export default function BookingSuccessTracker({ tripId }: BookingSuccessTrackerProps) {
  const { trackEvent } = useBookingAnalytics(tripId);

  useEffect(() => {
    // Track purchase_completed when component mounts (page loads)
    if (tripId) {
      trackEvent('purchase_completed', {
        timestamp: new Date().toISOString(),
      }).catch(console.error);
    }
  }, [tripId, trackEvent]);

  return null; // This component doesn't render anything
}
