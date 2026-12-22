// Pure helpers behind the values the booking-funnel events share (GA4 and the
// Meta pixel). No DOM access here, so they unit-test without a browser.

import { textLabelKey, type TripTextItem } from '@/lib/booking-settings/trip-text-items';

const DUTCH_MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maart',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Augustus',
  'September',
  'Oktober',
  'November',
  'December',
] as const;

const MONTH_IN_ISO_DATE = /^\d{4}-(\d{2})/;

/** Dutch, capitalized month of the trip's start date (the Woo "category"). */
export function tripItemCategory(startDate: string | null | undefined): string | undefined {
  const monthNumber = Number(MONTH_IN_ISO_DATE.exec(startDate ?? '')?.[1]);
  return DUTCH_MONTH_NAMES[monthNumber - 1];
}

function textValue(texts: readonly TripTextItem[] | undefined, label: string): string | undefined {
  const value = texts?.find((item) => textLabelKey(item.label) === textLabelKey(label))?.value;
  return value?.trim() || undefined;
}

export function tripItemCategories(
  startDate: string | null | undefined,
  texts?: readonly TripTextItem[],
): { category?: string; category2?: string } {
  const category =
    textValue(texts, 'GA4 categorie') ?? textValue(texts, 'Maand') ?? tripItemCategory(startDate);
  const category2 = textValue(texts, 'Pakket');
  return { category, ...(category2 ? { category2 } : {}) };
}

interface PricedRoomType {
  is_bookable?: boolean;
  price_per_person?: number;
}

/** The headline price the trip page shows: the cheapest bookable room type. */
export function lowestRoomPrice(
  roomtypes: readonly PricedRoomType[] | undefined,
): number | undefined {
  const prices = (roomtypes ?? [])
    .filter((room) => room.is_bookable !== false)
    .map((room) => room.price_per_person)
    .filter((price): price is number => typeof price === 'number' && price > 0);
  return prices.length > 0 ? Math.min(...prices) : undefined;
}

interface AmountPaidNowInput {
  paymentMethod: string | null;
  depositAmount: number | null;
  totalAmount: number | null;
}

/** What the customer pays at checkout: the deposit for deposit bookings, else the total. */
export function amountPaidNow(input: AmountPaidNowInput): number {
  const amount = input.paymentMethod === 'deposit' ? input.depositAmount : input.totalAmount;
  return amount ?? 0;
}

export interface CommonEventParams {
  page_title: string;
  event_url: string;
  user_role: 'guest';
  post_type: 'product';
  plugin: 'Rihlaah';
}

interface PageLocation {
  title: string;
  host: string;
  pathname: string;
}

/** The parameters PixelYourSite adds to every event, sent on every GA4 and Meta event. */
export function buildCommonEventParams(page: PageLocation): CommonEventParams {
  return {
    page_title: page.title,
    event_url: page.host + page.pathname,
    user_role: 'guest',
    post_type: 'product',
    plugin: 'Rihlaah',
  };
}

/** The trip-level values (item_category source, headline price) every call site passes to the funnel mirror. */
export function buildTripEventValues(trip: {
  startDate: string | null | undefined;
  roomtypes: readonly PricedRoomType[] | undefined;
  texts?: readonly TripTextItem[];
}) {
  return {
    tripStartDate: trip.startDate,
    fromPrice: lowestRoomPrice(trip.roomtypes),
    ...(trip.texts ? { tripTexts: trip.texts } : {}),
  };
}
