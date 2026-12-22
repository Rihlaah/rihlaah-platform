import { buildGaCartEvent, buildGaViewItem, type TripSubject } from './booking-event-payloads';
import { tripItemCategories } from './booking-event-values';

import type { EventType } from '@/hooks/useBookingAnalytics';
import type { TripTextItem } from '@/lib/booking-settings/trip-text-items';

// Pure mapping from the internal booking-funnel events (useBookingAnalytics)
// to the GA4 events fired via trackGaEvent (see ./ga.ts). Kept side-effect
// free so it can be unit-tested without a DOM or a gtag stub.

export interface GaEvent {
  name: string;
  params: Record<string, unknown>;
}

export interface GaMappingContext {
  tripSlug?: string | null;
  tripName?: string | null;
  bookingTotal?: number | null;
  // Desktop and mobile booking trees are BOTH always mounted (CSS-only
  // hidden/block split — see DesktopBookingView/MobileBookingView), so both
  // instantiate useBookingAnalytics and both would otherwise mirror the
  // view_page mount effect. Set to false on exactly one instance (mobile) so
  // view_item fires once per page load; omitted/true fires it (the default
  // for the desktop tree and for the custom-template branch, which never
  // mounts alongside a sibling instance).
  mirrorPageView?: boolean;
  // Trip start date (item_category = its Dutch month) and the headline price
  // (cheapest bookable room, the value of view_item / ViewContent).
  tripStartDate?: string | null;
  tripTexts?: readonly TripTextItem[];
  fromPrice?: number;
}

export function buildTripSubject(context: GaMappingContext): TripSubject | null {
  if (!context.tripSlug || !context.tripName) {
    return null;
  }
  return {
    id: context.tripSlug,
    name: context.tripName,
    ...tripItemCategories(context.tripStartDate, context.tripTexts),
  };
}

// One internal event can map to several GA events (Boek nu sends add_to_cart
// and begin_checkout); an empty array means "nothing to send".
type GaMapper = (
  metadata: Record<string, unknown> | undefined,
  context: GaMappingContext,
) => GaEvent[];

function readPaymentType(metadata: Record<string, unknown> | undefined): string | null {
  const method = metadata?.method;
  return typeof method === 'string' && method.length > 0 ? method : null;
}

function mapViewPage(_metadata: unknown, context: GaMappingContext): GaEvent[] {
  const trip = buildTripSubject(context);
  if (context.mirrorPageView === false || !trip) {
    return [];
  }
  return [{ name: 'view_item', params: buildGaViewItem(trip, context.fromPrice) }];
}

function mapStep1Completed(_metadata: unknown, context: GaMappingContext): GaEvent[] {
  const trip = buildTripSubject(context);
  if (!trip || context.bookingTotal == null) {
    return [];
  }
  const params = buildGaCartEvent(trip, context.bookingTotal);
  return [
    { name: 'add_to_cart', params },
    { name: 'begin_checkout', params },
  ];
}

function mapPaymentMethod(
  metadata: Record<string, unknown> | undefined,
  context: GaMappingContext,
): GaEvent[] {
  const paymentType = readPaymentType(metadata);
  if (!paymentType || context.bookingTotal == null) {
    return [];
  }
  return [
    {
      name: 'add_payment_info',
      params: { currency: 'EUR', value: context.bookingTotal, payment_type: paymentType },
    },
  ];
}

function mapPurchaseAttempt(_metadata: unknown, context: GaMappingContext): GaEvent[] {
  if (context.bookingTotal == null) {
    return [];
  }
  return [{ name: 'purchase_attempt', params: { currency: 'EUR', value: context.bookingTotal } }];
}

const EVENT_MAPPERS: Partial<Record<EventType, GaMapper>> = {
  view_page: mapViewPage,
  step_1_completed: mapStep1Completed,
  interaction_payment_method: mapPaymentMethod,
  purchase_attempt: mapPurchaseAttempt,
};

export function mapInternalEventToGa(
  eventType: EventType,
  metadata: Record<string, unknown> | undefined,
  context: GaMappingContext = {},
): GaEvent[] {
  const mapper = EVENT_MAPPERS[eventType];
  return mapper ? mapper(metadata, context) : [];
}
