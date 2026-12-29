import 'server-only';

import { insertBookingAnalyticsEvents } from '@/lib/repositories/sites/site-booking-repository';

import { findSiteTrip } from './site-booking-trip';

import type { SiteEventsRequest } from '@/lib/validations/sites-v1.schema';

// Card #756: POST /events records the booking funnel of a client site in
// booking_analytics_events, the table the trip dashboard reads, for a trip of
// the key's organization only. One insert per batch.

export async function recordSiteEvents(input: {
  organizationId: string;
  request: SiteEventsRequest;
}): Promise<'recorded' | 'unknown_trip'> {
  const { request } = input;
  const trip = await findSiteTrip({
    organizationId: input.organizationId,
    slug: request.trip_slug,
  });
  if (!trip) {
    return 'unknown_trip';
  }
  await insertBookingAnalyticsEvents(
    request.events.map((event) => ({
      trip_id: trip.id,
      session_id: request.session_id,
      event_type: event.type,
      device_type: request.device_type,
      metadata: event.metadata ?? null,
    })),
  );
  return 'recorded';
}
