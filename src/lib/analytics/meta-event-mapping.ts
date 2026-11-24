import {
  buildMetaAddToCart,
  buildMetaInitiateCheckout,
  buildMetaViewContent,
} from './booking-event-payloads';
import { buildTripSubject, type GaMappingContext } from './ga-event-mapping';

import type { EventType } from '@/hooks/useBookingAnalytics';

// Pure mapping from the internal booking-funnel events to the Meta pixel
// events fired via trackMetaEvent (see ./meta.ts). Mirrors ga-event-mapping.

export interface MetaEvent {
  name: string;
  params: Record<string, unknown>;
}

function mapViewPage(context: GaMappingContext): MetaEvent[] {
  const trip = buildTripSubject(context);
  if (context.mirrorPageView === false || !trip) {
    return [];
  }
  return [{ name: 'ViewContent', params: buildMetaViewContent(trip, context.fromPrice) }];
}

function mapStep1Completed(context: GaMappingContext): MetaEvent[] {
  const trip = buildTripSubject(context);
  if (!trip || context.bookingTotal == null) {
    return [];
  }
  return [
    { name: 'AddToCart', params: buildMetaAddToCart(trip, context.bookingTotal) },
    { name: 'InitiateCheckout', params: buildMetaInitiateCheckout(trip, context.bookingTotal) },
  ];
}

export function mapInternalEventToMeta(
  eventType: EventType,
  context: GaMappingContext = {},
): MetaEvent[] {
  if (eventType === 'view_page') {
    return mapViewPage(context);
  }
  return eventType === 'step_1_completed' ? mapStep1Completed(context) : [];
}
