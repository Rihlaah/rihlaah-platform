import { HAJJ_OVERVIEW_CURRENCY } from '@/lib/types/hajj-packages-overview';
import { HAJJ_ROOM_TYPES, type HajjRoomType } from '@/lib/validations/hajj-package.schema';

import type {
  OverviewAirportRow,
  OverviewFlightRow,
  OverviewPackageRow,
  OverviewStayRow,
} from './overview-rows';
import type {
  HajjOverviewFlight,
  HajjOverviewLeg,
  HajjOverviewPackage,
  HajjOverviewPrices,
  HajjOverviewStay,
  HajjPackagesOverview,
} from '@/lib/types/hajj-packages-overview';

// Rows of the active packages of a season to what the public page and the site API show.

/** The logo per airline id; an airline without one is not in the map. */
export type AirlineImages = ReadonlyMap<string, string>;

const PRICE_COLUMNS = {
  '1-persoons': 'price_1_person',
  '2-persoons': 'price_2_person',
  '3-persoons': 'price_3_person',
  '4-persoons': 'price_4_person',
} as const satisfies Record<HajjRoomType, keyof OverviewFlightRow>;

const CLOCK_LENGTH = 'HH:MM'.length;

const inOrder = <Row extends { sort_order: number }>(rows: Row[]): Row[] =>
  [...rows].sort((first, second) => first.sort_order - second.sort_order);

const clock = (time: string | null): string | null => time?.slice(0, CLOCK_LENGTH) ?? null;

function toStay(row: OverviewStayRow): HajjOverviewStay[] {
  const hotel = row.accommodations;
  if (!hotel) {
    return [];
  }
  return [
    {
      city: hotel.cities?.name ?? '',
      hotelName: hotel.name,
      stars: hotel.stars,
      imageUrl: hotel.image_url,
      distanceToMosqueMeters: hotel.distance_to_mosque_meters,
      checkInDate: row.check_in_date,
      checkOutDate: row.check_out_date,
    },
  ];
}

type Way = 'outbound' | 'return';

const placeOf = (airport: OverviewAirportRow | null) => ({
  city: airport?.city ?? null,
  iata: airport?.iata_code ?? null,
});

/** Null when nothing of this way is filled in. */
function toLeg(row: OverviewFlightRow, way: Way): HajjOverviewLeg | null {
  const from = placeOf(row[`${way}_departure_airport`]);
  const to = placeOf(row[`${way}_arrival_airport`]);
  const departureTime = clock(row[`${way}_departure_time`]);
  const arrivalTime = clock(row[`${way}_arrival_time`]);
  if (![from.city, to.city, departureTime, arrivalTime].some(Boolean)) {
    return null;
  }
  return {
    departureCity: from.city,
    departureIata: from.iata,
    departureTime,
    arrivalCity: to.city,
    arrivalIata: to.iata,
    arrivalTime,
    arrivalDayOffset: row[`${way}_arrival_day_offset`],
  };
}

/** Only the room types that are ticked on the package and have a price. */
function toPrices(row: OverviewFlightRow, offered: HajjRoomType[]): HajjOverviewPrices {
  return Object.fromEntries(
    offered.flatMap((type) => {
      const price = row[PRICE_COLUMNS[type]];
      return price === null ? [] : [[type, price]];
    }),
  );
}

function toFlight(
  row: OverviewFlightRow,
  offered: HajjRoomType[],
  images: AirlineImages,
): HajjOverviewFlight[] {
  if (!row.airlines) {
    return [];
  }
  return [
    {
      airline: row.airlines.name,
      airlineIata: row.airlines.iata_code,
      airlineImageUrl: images.get(row.airlines.id) ?? null,
      flightPrice: row.flight_price,
      note: row.note,
      outbound: toLeg(row, 'outbound'),
      return: toLeg(row, 'return'),
      prices: toPrices(row, offered),
    },
  ];
}

function toOverviewPackage(row: OverviewPackageRow, images: AirlineImages): HajjOverviewPackage {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    startDate: row.start_date,
    endDate: row.end_date,
    stays: inOrder(row.hajj_package_stays).flatMap(toStay),
    flights: inOrder(row.hajj_package_flights).flatMap((flight) =>
      toFlight(flight, row.room_types, images),
    ),
  };
}

const isListed = (item: HajjOverviewPackage): boolean =>
  item.stays.length > 0 || item.flights.length > 0;

function roomTypesOf(items: HajjOverviewPackage[]): HajjRoomType[] {
  const priced = new Set(
    items.flatMap((item) => item.flights.flatMap((flight) => Object.keys(flight.prices))),
  );
  return HAJJ_ROOM_TYPES.filter((type) => priced.has(type)).reverse();
}

/** Null when no package has a stay or a flight: the page shows no overview then. */
export function toPackagesOverview(
  rows: OverviewPackageRow[],
  images: AirlineImages = new Map(),
): HajjPackagesOverview | null {
  const items = rows.map((row) => toOverviewPackage(row, images)).filter(isListed);
  if (items.length === 0) {
    return null;
  }
  return { currency: HAJJ_OVERVIEW_CURRENCY, roomTypes: roomTypesOf(items), items };
}
