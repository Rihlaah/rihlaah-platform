import { formatCalendarSpan, formatNumber } from '@/lib/i18n/format';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type {
  HajjOverviewFlight,
  HajjOverviewLeg,
  HajjOverviewPackage,
  HajjPackagesOverview,
} from '@/lib/types/hajj-packages-overview';
import type { HajjRoomType } from '@/lib/validations/hajj-package.schema';

// What the public Hajj page prints of the packages overview: one row per package with its hotel
// per city, airlines and price per room type, and the details behind the row. The client websites
// build the same view from the site API.

const MISSING = '–';
/** "Pakket 103": the table shows "103", a screen reader reads the whole name. */
const NAME_PREFIX = /^(Pakket\s+)(\S.*)$/i;
const PILL_TONES = ['luxe', 'premium', 'standaard'] as const;
const DEFAULT_TONE = 'standaard';
const CENTS = 2;

type PillTone = (typeof PILL_TONES)[number];

/** The names of a room type; `translate` is the `hajj.public.packagesOverview` translator. */
const ROOM_NAMES: Record<
  HajjRoomType,
  { short: (translate: Translate) => string; long: (translate: Translate) => string }
> = {
  '1-persoons': {
    short: (translate) => translate('rooms.single.short'),
    long: (translate) => translate('rooms.single.long'),
  },
  '2-persoons': {
    short: (translate) => translate('rooms.double.short'),
    long: (translate) => translate('rooms.double.long'),
  },
  '3-persoons': {
    short: (translate) => translate('rooms.triple.short'),
    long: (translate) => translate('rooms.triple.long'),
  },
  '4-persoons': {
    short: (translate) => translate('rooms.quad.short'),
    long: (translate) => translate('rooms.quad.long'),
  },
};

export interface OverviewLegView {
  label: string;
  from: string;
  to: string;
  /** "+1" when it lands a day later. */
  plus: string | null;
}

export interface OverviewPriceView {
  room: HajjRoomType;
  roomName: string;
  /** Null: not available. */
  text: string | null;
  value: number | null;
  /** The airlines ask different prices, so this is the lowest one. */
  from: boolean;
}

export interface OverviewAirlineView {
  name: string;
  logo: string | null;
}

export interface OverviewItemView {
  id: string;
  prefix: string;
  label: string;
  pill: { tone: PillTone; text: string } | null;
  period: string;
  hotels: string[];
  airlines: OverviewAirlineView[];
  prices: OverviewPriceView[];
  stays: { city: string; hotel: string; dates: string }[];
  times: { airline: string; logo: string | null; note: string | null; legs: OverviewLegView[] }[];
  columns: { heading: string; flightPrice: string | null }[];
  rows: { room: HajjRoomType; label: string; cells: (string | null)[] }[];
}

export interface OverviewSectionView {
  roomTypes: { key: HajjRoomType; name: string }[];
  cities: string[];
  items: OverviewItemView[];
}

export interface OverviewSectionContext {
  translate: Translate;
  locale: EnabledLocale;
  /** The year of the section's title; dates of that year are written without it. */
  year: string | null;
}

interface BuildContext extends OverviewSectionContext {
  cities: string[];
  roomTypes: HajjRoomType[];
}

function amount(value: number, locale: EnabledLocale, digits = CENTS): string {
  const options = { minimumFractionDigits: digits, maximumFractionDigits: CENTS };
  return formatNumber(value, locale, options);
}

function nameOf(name: string): { prefix: string; label: string } {
  const match = NAME_PREFIX.exec(name);
  return match ? { prefix: match[1], label: match[2] } : { prefix: '', label: name };
}

function pillOf(category: string | null): OverviewItemView['pill'] {
  if (!category) {
    return null;
  }
  const tone = PILL_TONES.find((known) => known === category.trim().toLowerCase());
  return { tone: tone ?? DEFAULT_TONE, text: category };
}

function hotelsIn(item: HajjOverviewPackage, city: string): string {
  const names = item.stays.filter((stay) => stay.city === city).map((stay) => stay.hotelName);
  return names.join(', ') || MISSING;
}

function priceOf(
  flights: HajjOverviewFlight[],
  room: HajjRoomType,
  { translate, locale }: BuildContext,
): OverviewPriceView {
  const asked = flights.map((flight) => flight.prices[room]).filter((price) => price !== undefined);
  const value = asked.length > 0 ? Math.min(...asked) : null;
  return {
    room,
    roomName: ROOM_NAMES[room].short(translate),
    text: value === null ? null : amount(value, locale),
    value,
    from: new Set(asked).size > 1,
  };
}

const airportOf = (iata: string | null, city: string | null, time: string | null): string =>
  [iata ?? city, time].filter(Boolean).join(' ') || '?';

function legView(label: string, leg: HajjOverviewLeg): OverviewLegView {
  return {
    label,
    from: airportOf(leg.departureIata, leg.departureCity, leg.departureTime),
    to: airportOf(leg.arrivalIata, leg.arrivalCity, leg.arrivalTime),
    plus: leg.arrivalDayOffset > 0 ? `+${leg.arrivalDayOffset}` : null,
  };
}

function legsOf(flight: HajjOverviewFlight, translate: Translate): OverviewLegView[] {
  const outbound = flight.outbound ? [legView(translate('outbound'), flight.outbound)] : [];
  const back = flight.return ? [legView(translate('return'), flight.return)] : [];
  return [...outbound, ...back];
}

/** Nothing to say about the times: no row for them. */
function timesOf(flights: HajjOverviewFlight[], translate: Translate): OverviewItemView['times'] {
  const times = flights.map((flight) => ({
    airline: flight.airline,
    logo: flight.airlineImageUrl,
    note: flight.note,
    legs: legsOf(flight, translate),
  }));
  return times.some((flight) => flight.legs.length > 0 || flight.note) ? times : [];
}

function columnsOf(
  flights: HajjOverviewFlight[],
  { translate, locale }: BuildContext,
): OverviewItemView['columns'] {
  if (flights.length < 2) {
    return [{ heading: translate('price'), flightPrice: null }];
  }
  return flights.map(({ airline, flightPrice }) => {
    const digits = Number.isInteger(flightPrice) ? 0 : CENTS;
    const priced = flightPrice === null ? null : amount(flightPrice, locale, digits);
    return {
      heading: translate('airlinePrice', { airline }),
      flightPrice: priced && translate('flightPrice', { amount: priced }),
    };
  });
}

function rowsOf(
  flights: HajjOverviewFlight[],
  { translate, locale, roomTypes }: BuildContext,
): OverviewItemView['rows'] {
  const options = flights.length > 0 ? flights : [null];
  return roomTypes.map((room) => ({
    room,
    label: ROOM_NAMES[room].long(translate),
    cells: options.map((flight) => {
      const price = flight?.prices[room];
      return price === undefined ? null : amount(price, locale);
    }),
  }));
}

function staysOf(item: HajjOverviewPackage, { locale, year }: BuildContext) {
  return item.stays.map((stay) => ({
    city: stay.city,
    hotel: stay.hotelName,
    dates: formatCalendarSpan({ start: stay.checkInDate, end: stay.checkOutDate }, locale, year),
  }));
}

function itemView(item: HajjOverviewPackage, context: BuildContext): OverviewItemView {
  const period = { start: item.startDate, end: item.endDate };
  return {
    id: item.id,
    ...nameOf(item.name),
    pill: pillOf(item.category),
    period: formatCalendarSpan(period, context.locale, context.year) || MISSING,
    hotels: context.cities.map((city) => hotelsIn(item, city)),
    airlines: item.flights.map((flight) => ({
      name: flight.airline,
      logo: flight.airlineImageUrl,
    })),
    prices: context.roomTypes.map((room) => priceOf(item.flights, room, context)),
    stays: staysOf(item, context),
    times: timesOf(item.flights, context.translate),
    columns: columnsOf(item.flights, context),
    rows: rowsOf(item.flights, context),
  };
}

export function overviewSectionView(
  overview: HajjPackagesOverview,
  context: OverviewSectionContext,
): OverviewSectionView {
  const cities = [...new Set(overview.items.flatMap((item) => item.stays.map(({ city }) => city)))];
  const build = { ...context, cities, roomTypes: overview.roomTypes };
  return {
    cities,
    roomTypes: overview.roomTypes.map((key) => ({
      key,
      name: ROOM_NAMES[key].short(context.translate),
    })),
    items: overview.items.map((item) => itemView(item, build)),
  };
}
