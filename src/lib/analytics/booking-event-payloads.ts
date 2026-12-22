// Pure builders for the GA4 and Meta pixel payloads of the booking funnel.
// They reproduce what Celebrity Hajj's WordPress site (PixelYourSite) sends,
// so both sites report the same events and parameters. The common params
// (page_title, user_role, ...) are added by the transports, not here.

const CURRENCY = 'EUR';

export interface TripSubject {
  id: string;
  name: string;
  category?: string;
  category2?: string;
}

function gaItems(trip: TripSubject, price: number | undefined) {
  return [
    {
      item_id: trip.id,
      item_name: trip.name,
      quantity: 1,
      price,
      item_category: trip.category,
      ...(trip.category2 ? { item_category2: trip.category2 } : {}),
    },
  ];
}

function gaEcommerce(trip: TripSubject, value: number | undefined) {
  return {
    event_category: 'ecommerce',
    currency: CURRENCY,
    value,
    items: gaItems(trip, value),
  };
}

function metaContent(trip: TripSubject) {
  return {
    content_ids: [trip.id],
    content_type: 'product',
    content_name: trip.name,
    category_name: trip.category,
  };
}

export function buildGaViewItem(trip: TripSubject, fromPrice: number | undefined) {
  return gaEcommerce(trip, fromPrice);
}

export function buildGaCartEvent(trip: TripSubject, bookingTotal: number) {
  return gaEcommerce(trip, bookingTotal);
}

export function buildGaPurchase(trip: TripSubject, input: { orderId: string; amount: number }) {
  return { ...gaEcommerce(trip, input.amount), transaction_id: input.orderId };
}

export function buildMetaViewContent(trip: TripSubject, fromPrice: number | undefined) {
  return {
    ...metaContent(trip),
    value: fromPrice,
    currency: CURRENCY,
    contents: [{ id: trip.id, quantity: 1 }],
    product_price: fromPrice,
  };
}

export function buildMetaAddToCart(trip: TripSubject, bookingTotal: number) {
  return {
    ...metaContent(trip),
    value: bookingTotal,
    currency: CURRENCY,
    contents: [{ id: trip.id, quantity: 1, item_price: bookingTotal }],
  };
}

export function buildMetaInitiateCheckout(trip: TripSubject, bookingTotal: number) {
  return { ...buildMetaAddToCart(trip, bookingTotal), num_items: 1 };
}

export function buildMetaPurchase(trip: TripSubject, input: { orderId: string; amount: number }) {
  return {
    ...metaContent(trip),
    contents: [{ id: trip.id, quantity: 1, item_price: input.amount }],
    num_items: 1,
    value: input.amount,
    currency: CURRENCY,
    order_id: input.orderId,
  };
}
