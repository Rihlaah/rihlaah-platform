'use client';

import Image from 'next/image';

import { isIntercityTransport, toYMD } from '@/lib/utils/booking-transport-utils';

import type { BookingAccommodation } from '@/components/booking/DesktopBookingView';

/* ── Constants ────────────────────────────────────────────────── */

const COLUMN_WIDTH = 65;
const CONTAINER_HEIGHT = 420;
const DAY_MS = 24 * 60 * 60 * 1000;
const FLIGHT_ITEM_HEIGHT = 80;
const FLIGHT_ITEM_SPACING = 4;
const TRANSPORT_BASE_TOP = 224;
const TRANSPORT_STACK_OFFSET = 24;

const BASE_ITEM_CLASS =
  'absolute rounded-lg text-white px-1 py-1 flex flex-col items-center justify-center shadow-sm z-10 text-center leading-tight whitespace-normal overflow-hidden';

/* ── Interfaces ───────────────────────────────────────────────── */

interface MobileTimelineProps {
  trip: { startdatum: string; einddatum: string };
  days: Date[];
  flights: Record<string, unknown>[];
  accommodations: BookingAccommodation[];
  transport: Record<string, unknown>[];
  activities: Record<string, unknown>[];
  buttonColor: string | null;
}

interface TimelineDateHeadersProps {
  days: Date[];
}

interface FlightItemsProps {
  day: Date;
  dayIndex: number;
  flights: Record<string, unknown>[];
  tripStartdatum: string;
  tripEinddatum: string;
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
}

interface AccommodationItemsProps {
  accommodations: BookingAccommodation[];
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
}

interface TransportItemsProps {
  day: Date;
  dayIndex: number;
  transport: Record<string, unknown>[];
  accommodations: BookingAccommodation[];
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
}

interface ActivityItemsProps {
  activities: Record<string, unknown>[];
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
}

interface TimelineIconProps {
  src: string;
  alt: string;
  size?: 'small' | 'medium';
}

/* ── Helpers ──────────────────────────────────────────────────── */

function createPositionCalculator(startdatum: string) {
  return (dateStr: string | null): number => {
    if (!dateStr) {
      return 0;
    }
    const date = new Date(dateStr);
    const dateNoon = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      12,
      0,
      0,
    ).getTime();
    const startDate = new Date(startdatum);
    const startNoon = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate(),
      12,
      0,
      0,
    ).getTime();
    const daysDiff = Math.floor((dateNoon - startNoon) / DAY_MS);
    return Math.max(0, daysDiff) * COLUMN_WIDTH;
  };
}

function buildTransportLabel(
  transportItem: Record<string, unknown>,
  accommodations: BookingAccommodation[],
): string {
  const transDateStr = toYMD(transportItem.transport_date as string);
  const originAccommodation = accommodations?.find(
    (acc) => toYMD(acc.check_out_date as string) === transDateStr,
  );
  const destinationAccommodation = accommodations?.find(
    (acc) => toYMD(acc.check_in_date as string) === transDateStr,
  );

  const fromCity = extractCity(originAccommodation);
  const toCity = extractCity(destinationAccommodation);

  if (fromCity && toCity) {
    return `${fromCity} \u2192 ${toCity}`;
  }

  return buildLabelFromRouteName(transportItem.route_name as string, fromCity, toCity);
}

function extractCity(accommodation: BookingAccommodation | undefined): string | null {
  if (!accommodation) {
    return null;
  }
  if (accommodation.city && String(accommodation.city).trim() !== '') {
    return String(accommodation.city);
  }
  return accommodation.hotel_name ? 'Stad onbekend' : null;
}

function buildLabelFromRouteName(
  routeName: string,
  fromCity: string | null,
  toCity: string | null,
): string {
  const cleanedRoute = routeName
    .replace(/Station\s+/gi, '')
    .replace(/\s*>\s*/g, ' \u2192 ')
    .replace(/Hotel\s+/gi, '');
  const parts = cleanedRoute.split(/\u2192/);
  const origin = fromCity || parts[0]?.trim() || '?';
  const destination = toCity || parts[1]?.trim() || '?';
  return `${origin} \u2192 ${destination}`;
}

function formatDateRange(startdatum: string, einddatum: string): string {
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  };
  const start = new Date(startdatum).toLocaleDateString('nl-NL', options);
  const end = new Date(einddatum).toLocaleDateString('nl-NL', options);
  return `${start} t/m ${end}`;
}

function isUmrahActivity(activity: Record<string, unknown>): boolean {
  const name = String(activity.naam || activity.activiteit_naam || '').toLowerCase();
  return name.includes('umrah');
}

function isHeenFlight(flight: Record<string, unknown>): boolean {
  return flight.flight_type === 'heen' || flight.flight_type === 'heenreis';
}

function isTerugFlight(flight: Record<string, unknown>): boolean {
  return flight.flight_type === 'terug' || flight.flight_type === 'terugreis';
}

function getTransportIconSrc(transportItem: Record<string, unknown>): string {
  return transportItem.transport_type === 'trein' ? '/travel/trein.png' : '/travel/bus.png';
}

/* ── Sub-components ───────────────────────────────────────────── */

function TimelineIcon({ src, alt, size = 'small' }: TimelineIconProps) {
  const sizeClass = size === 'medium' ? 'h-5 w-5' : 'h-4 w-4';
  return (
    <div className={`relative mb-1 ${sizeClass} shrink-0`}>
      <Image src={src} alt={alt} fill className="object-contain brightness-0 invert" />
    </div>
  );
}

function TimelineDateHeaders({ days }: TimelineDateHeadersProps) {
  return (
    <>
      {days.map((day, index) => (
        <div
          key={index}
          className="absolute top-0 bottom-0 flex flex-col items-center border-r border-gray-100/50"
          style={{ left: `${index * COLUMN_WIDTH}px`, width: `${COLUMN_WIDTH}px` }}
        >
          <div className="mt-2 text-[10px] font-medium text-gray-400">
            {day.toLocaleDateString('nl-NL', { day: '2-digit', month: 'short' })}
          </div>
        </div>
      ))}
    </>
  );
}

function renderFlightList(config: {
  flightsList: Record<string, unknown>[];
  direction: 'heen' | 'terug';
  dayIndex: number;
  baseTop: number;
  leftPosition: number;
  itemStyle: React.CSSProperties;
  offset: number;
}) {
  const step = FLIGHT_ITEM_HEIGHT + FLIGHT_ITEM_SPACING;
  return config.flightsList.map((_, index) =>
    renderFlightItem({
      direction: config.direction,
      dayIndex: config.dayIndex,
      index,
      topPosition: config.baseTop + (config.offset + index) * step,
      leftPosition: config.leftPosition,
      itemStyle: config.itemStyle,
      totalCount: config.flightsList.length,
    }),
  );
}

function FlightItems({
  day,
  dayIndex,
  flights,
  tripStartdatum,
  tripEinddatum,
  getPosition,
  itemStyle,
}: FlightItemsProps) {
  const dayStr = toYMD(day);
  const heenFlights = filterFlightsForDay({
    flights,
    dayStr,
    fallbackDate: tripStartdatum,
    typeFilter: isHeenFlight,
  });
  const terugFlights = filterFlightsForDay({
    flights,
    dayStr,
    fallbackDate: tripEinddatum,
    typeFilter: isTerugFlight,
  });
  const position = getPosition(dayStr);
  const baseTop = 8;

  return (
    <div key={`flights-day-${dayIndex}`}>
      {renderFlightList({
        flightsList: heenFlights,
        direction: 'heen',
        dayIndex,
        baseTop,
        leftPosition: position,
        itemStyle,
        offset: 0,
      })}
      {renderFlightList({
        flightsList: terugFlights,
        direction: 'terug',
        dayIndex,
        baseTop,
        leftPosition: position,
        itemStyle,
        offset: heenFlights.length,
      })}
    </div>
  );
}

function filterFlightsForDay(config: {
  flights: Record<string, unknown>[];
  dayStr: string;
  fallbackDate: string;
  typeFilter: (f: Record<string, unknown>) => boolean;
}): Record<string, unknown>[] {
  const { flights, dayStr, fallbackDate, typeFilter } = config;
  return (
    flights?.filter((flight) => {
      if (!typeFilter(flight)) {
        return false;
      }
      const flightDate = (flight.flight_date as string) || fallbackDate;
      return flightDate ? toYMD(flightDate) === dayStr : false;
    }) || []
  );
}

function renderFlightItem(config: {
  direction: 'heen' | 'terug';
  dayIndex: number;
  index: number;
  topPosition: number;
  leftPosition: number;
  itemStyle: React.CSSProperties;
  totalCount: number;
}) {
  const { direction, dayIndex, index, topPosition, leftPosition, itemStyle, totalCount } = config;
  const isHeen = direction === 'heen';
  const icon = isHeen ? '/travel/heenvlucht.png' : '/travel/terugvlucht.png';
  const label = isHeen ? 'Heenvlucht' : 'Terugvlucht';
  const suffix = totalCount > 1 ? ` ${index + 1}` : '';

  return (
    <div
      key={`flight-${direction}-${dayIndex}-${index}`}
      className={`${BASE_ITEM_CLASS} h-auto min-h-[80px]`}
      style={{
        ...itemStyle,
        left: `${leftPosition + 2}px`,
        width: `${COLUMN_WIDTH - 4}px`,
        top: `${topPosition}px`,
      }}
    >
      <TimelineIcon src={icon} alt="vlucht" />
      <span className="text-[9px] leading-tight font-bold">
        {label}
        {suffix}
      </span>
    </div>
  );
}

function AccommodationItems({ accommodations, getPosition, itemStyle }: AccommodationItemsProps) {
  return (
    <>
      {accommodations?.map((accommodation, index) => {
        if (!accommodation.check_in_date || !accommodation.check_out_date) {
          return null;
        }
        return renderAccommodationItem({ accommodation, index, getPosition, itemStyle });
      })}
    </>
  );
}

function renderAccommodationItem(config: {
  accommodation: BookingAccommodation;
  index: number;
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
}) {
  const { accommodation, index, getPosition, itemStyle } = config;
  const startPos = getPosition(accommodation.check_in_date as string);
  const endPos = getPosition(accommodation.check_out_date as string);
  const width = Math.max(endPos - startPos, COLUMN_WIDTH);
  const nights = Math.round(
    (new Date(accommodation.check_out_date as string).getTime() -
      new Date(accommodation.check_in_date as string).getTime()) /
      DAY_MS,
  );

  return (
    <div
      key={`stay-${index}`}
      className={`${BASE_ITEM_CLASS} top-32 z-20 h-20`}
      style={{ ...itemStyle, left: `${startPos + 2}px`, width: `${width - 4}px` }}
    >
      <div className="mb-0.5 flex w-full flex-col items-center">
        <TimelineIcon src="/travel/verblijf.png" alt="verblijf" />
        <span className="line-clamp-2 text-[9px] font-bold">
          {accommodation.hotel_name || accommodation.city}
        </span>
      </div>
      <div className="mt-auto text-[8px] opacity-80">{nights} nachten</div>
    </div>
  );
}

function TransportItems({
  day,
  dayIndex,
  transport,
  accommodations,
  getPosition,
  itemStyle,
}: TransportItemsProps) {
  const dayStr = toYMD(day);
  const dailyTransports = filterIntercityTransport(transport, dayStr);

  if (dailyTransports.length === 0) {
    return null;
  }

  const position = getPosition(dayStr);

  return (
    <div key={`transport-day-${dayIndex}`}>
      {dailyTransports.map((transportItem, index) => {
        const currentTop = TRANSPORT_BASE_TOP + index * TRANSPORT_STACK_OFFSET;
        const label = buildTransportLabel(transportItem, accommodations);
        return renderTransportItem({
          transportItem,
          dayIndex,
          index,
          topPosition: currentTop,
          leftPosition: position,
          itemStyle,
          label,
        });
      })}
    </div>
  );
}

function filterIntercityTransport(
  transport: Record<string, unknown>[],
  dayStr: string,
): Record<string, unknown>[] {
  return (
    transport?.filter((item) => {
      if (!item.transport_date) {
        return false;
      }
      if (!isIntercityTransport(item)) {
        return false;
      }
      return toYMD(item.transport_date as string) === dayStr;
    }) || []
  );
}

function renderTransportItem(config: {
  transportItem: Record<string, unknown>;
  dayIndex: number;
  index: number;
  topPosition: number;
  leftPosition: number;
  itemStyle: React.CSSProperties;
  label: string;
}) {
  const { transportItem, dayIndex, index, topPosition, leftPosition, itemStyle, label } = config;
  return (
    <div
      key={`trans-${dayIndex}-${index}`}
      className={`${BASE_ITEM_CLASS} h-20`}
      style={{
        ...itemStyle,
        left: `${leftPosition + 2}px`,
        width: `${COLUMN_WIDTH - 4}px`,
        top: `${topPosition}px`,
        zIndex: 30,
      }}
    >
      <TimelineIcon src={getTransportIconSrc(transportItem)} alt="transport" size="medium" />
      <span className="line-clamp-3 text-[8px] leading-tight font-bold">{label}</span>
    </div>
  );
}

function ActivityItems({ activities, getPosition, itemStyle }: ActivityItemsProps) {
  const umrahActivities = activities?.filter(isUmrahActivity) || [];

  return (
    <>
      {umrahActivities.map((activity, index) => {
        if (!activity.datum) {
          return null;
        }
        return renderActivityItem({ activity, index, getPosition, itemStyle });
      })}
    </>
  );
}

function renderActivityItem(config: {
  activity: Record<string, unknown>;
  index: number;
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
}) {
  const { activity, index, getPosition, itemStyle } = config;
  const position = getPosition(activity.datum as string);
  return (
    <div
      key={`act-${index}`}
      className={`${BASE_ITEM_CLASS} top-80 h-20`}
      style={{
        ...itemStyle,
        left: `${position + 2}px`,
        width: `${COLUMN_WIDTH - 4}px`,
      }}
    >
      <TimelineIcon src="/travel/umrah.png" alt="umrah" size="medium" />
      <span className="line-clamp-3 text-[9px] leading-tight font-bold">
        Verrichten van de Umrah
      </span>
    </div>
  );
}

/* ── Timeline Grid ────────────────────────────────────────────── */

interface TimelineGridProps {
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
}

function TimelineGridContent(props: MobileTimelineProps & TimelineGridProps) {
  const { days, flights, accommodations, transport, activities, trip } = props;
  const { getPosition, itemStyle } = props;
  return (
    <>
      <TimelineDateHeaders days={days} />
      {days.map((day, dayIndex) => (
        <FlightItems
          key={`flight-row-${dayIndex}`}
          day={day}
          dayIndex={dayIndex}
          flights={flights}
          tripStartdatum={trip.startdatum}
          tripEinddatum={trip.einddatum}
          getPosition={getPosition}
          itemStyle={itemStyle}
        />
      ))}
      <AccommodationItems
        accommodations={accommodations}
        getPosition={getPosition}
        itemStyle={itemStyle}
      />
      {days.map((day, dayIndex) => (
        <TransportItems
          key={`transport-row-${dayIndex}`}
          day={day}
          dayIndex={dayIndex}
          transport={transport}
          accommodations={accommodations}
          getPosition={getPosition}
          itemStyle={itemStyle}
        />
      ))}
      <ActivityItems activities={activities} getPosition={getPosition} itemStyle={itemStyle} />
    </>
  );
}

function TimelineGrid(props: MobileTimelineProps & TimelineGridProps) {
  const timelineWidth = Math.max(props.days.length * COLUMN_WIDTH, 350);
  return (
    <div className="no-scrollbar w-full overflow-x-auto">
      <div
        className="relative rounded-xl border border-gray-100/50 bg-yellow-50/20"
        style={{ height: `${CONTAINER_HEIGHT}px`, width: `${timelineWidth}px`, minWidth: '100%' }}
      >
        <TimelineGridContent {...props} />
      </div>
    </div>
  );
}

/* ── Main Component ───────────────────────────────────────────── */

export default function MobileTimeline(props: MobileTimelineProps) {
  const { trip, buttonColor } = props;
  const getPosition = createPositionCalculator(trip.startdatum);
  const itemStyle = { backgroundColor: buttonColor || '#b8860b' };

  return (
    <div className="mx-4 mb-8 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <h2 className="mb-1 text-lg font-bold">Zo ziet uw reis eruit</h2>
      <p className="mb-6 text-xs text-gray-500">
        {trip.startdatum && trip.einddatum ? formatDateRange(trip.startdatum, trip.einddatum) : ''}
      </p>
      <TimelineGrid {...props} getPosition={getPosition} itemStyle={itemStyle} />
    </div>
  );
}
