import type { EventType } from '@/hooks/useBookingAnalytics';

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
}

interface GaItem {
  item_id: string;
  item_name: string;
}

type GaMapper = (
  metadata: Record<string, unknown> | undefined,
  context: GaMappingContext,
) => GaEvent | null;

function buildTripItems(context: GaMappingContext): GaItem[] | null {
  if (!context.tripSlug || !context.tripName) {
    return null;
  }
  return [{ item_id: context.tripSlug, item_name: context.tripName }];
}

function readPaymentType(metadata: Record<string, unknown> | undefined): string | null {
  const method = metadata?.method;
  return typeof method === 'string' && method.length > 0 ? method : null;
}

function mapViewPage(_metadata: unknown, context: GaMappingContext): GaEvent | null {
  if (context.mirrorPageView === false) {
    return null;
  }
  const items = buildTripItems(context);
  return items ? { name: 'view_item', params: { currency: 'EUR', items } } : null;
}

function mapStep1Completed(_metadata: unknown, context: GaMappingContext): GaEvent | null {
  const items = buildTripItems(context);
  if (!items || context.bookingTotal == null) {
    return null;
  }
  return {
    name: 'begin_checkout',
    params: { currency: 'EUR', value: context.bookingTotal, items },
  };
}

function mapPaymentMethod(
  metadata: Record<string, unknown> | undefined,
  context: GaMappingContext,
): GaEvent | null {
  const paymentType = readPaymentType(metadata);
  if (!paymentType || context.bookingTotal == null) {
    return null;
  }
  return {
    name: 'add_payment_info',
    params: { currency: 'EUR', value: context.bookingTotal, payment_type: paymentType },
  };
}

function mapPurchaseAttempt(_metadata: unknown, context: GaMappingContext): GaEvent | null {
  if (context.bookingTotal == null) {
    return null;
  }
  return { name: 'purchase_attempt', params: { currency: 'EUR', value: context.bookingTotal } };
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
): GaEvent | null {
  const mapper = EVENT_MAPPERS[eventType];
  return mapper ? mapper(metadata, context) : null;
}
