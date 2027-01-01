'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { formatDayMonthShort } from '@/lib/i18n/format';
import { directionOf, type EnabledLocale } from '@/lib/i18n/locale-registry';
import { formatBookingDateRange } from '@/lib/utils/booking-date-text';
import { isIntercityTransport, toYMD } from '@/lib/utils/booking-transport-utils';
import { destinationStayOn, hotelNightStart } from '@/lib/utils/hotel-night';
import UpgradeHotelBadge from '@/components/booking/UpgradeHotelBadge';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { BookingAccommodation } from '@/components/booking/DesktopBookingView';

/* ── Constants ────────────────────────────────────────────────── */

const COLUMN_WIDTH = 65;
const CONTAINER_HEIGHT = 420;
const DAY_MS = 24 * 60 * 60 * 1000;
const FLIGHT_ITEM_HEIGHT = 80;
const FLIGHT_ITEM_SPACING = 4;
const TRANSPORT_BASE_TOP = 224;
const TRANSPORT_STACK_OFFSET = 24;
const ACTIVITY_TOP = 320;
/** The extra room a one-night stay with an upgrade hotel takes to name that hotel. */
const NARROW_UPGRADE_SHIFT = 56;

const BASE_ITEM_CLASS =
  'absolute rounded-lg text-white px-1 py-1 flex flex-col items-center justify-center shadow-sm z-10 text-center leading-tight whitespace-normal overflow-hidden';

/* ── Interfaces ───────────────────────────────────────────────── */

interface MobileTimelineProps {
  trip: { start_date: string; end_date: string };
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
  tripStartDate: string;
  tripEndDate: string;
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
  top: number;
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

function createPositionCalculator(start_date: string) {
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
    const startDate = new Date(start_date);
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

interface RouteWording {
  unknownCity: string;
  joinCities: (from: string, to: string) => string;
}

/**
 * Left to right: `A → B`. Right to left: the arrow points left and each city is isolated, so
 * a Latin city name next to an Arabic one cannot reorder the route.
 */
function routeWordingOf(locale: EnabledLocale, unknownCity: string): RouteWording {
  const isRightToLeft = directionOf(locale) === 'rtl';
  return {
    unknownCity,
    joinCities: (from, to) =>
      isRightToLeft ? `\u2068${from}\u2069 \u2190 \u2068${to}\u2069` : `${from} \u2192 ${to}`,
  };
}

function buildTransportLabel(
  transportItem: Record<string, unknown>,
  accommodations: BookingAccommodation[],
  wording: RouteWording,
): string {
  const transDateStr = toYMD(transportItem.transport_date as string);
  const originAccommodation = accommodations?.find(
    (acc) => toYMD(acc.check_out_date as string) === transDateStr,
  );
  const destinationAccommodation = destinationStayOn(accommodations ?? [], transDateStr);

  const cities = {
    from: extractCity(originAccommodation, wording.unknownCity),
    to: extractCity(destinationAccommodation, wording.unknownCity),
  };

  if (cities.from && cities.to) {
    return wording.joinCities(cities.from, cities.to);
  }

  return buildLabelFromRouteName(transportItem.route_name as string, cities, wording);
}

function extractCity(
  accommodation: BookingAccommodation | undefined,
  unknownCity: string,
): string | null {
  if (!accommodation) {
    return null;
  }
  if (accommodation.city && String(accommodation.city).trim() !== '') {
    return String(accommodation.city);
  }
  return accommodation.hotel_name ? unknownCity : null;
}

function buildLabelFromRouteName(
  routeName: string,
  cities: { from: string | null; to: string | null },
  wording: RouteWording,
): string {
  const cleanedRoute = routeName
    .replace(/Station\s+/gi, '')
    .replace(/\s*>\s*/g, ' \u2192 ')
    .replace(/Hotel\s+/gi, '');
  const parts = cleanedRoute.split(/\u2192/);
  const origin = cities.from || parts[0]?.trim() || '?';
  const destination = cities.to || parts[1]?.trim() || '?';
  return wording.joinCities(origin, destination);
}

function isUmrahActivity(activity: Record<string, unknown>): boolean {
  const name = String(activity.name || activity.activiteit_naam || '').toLowerCase();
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
  const locale = useAppLocale();
  return (
    <>
      {days.map((day, index) => (
        <div
          key={index}
          className="absolute top-0 bottom-0 flex flex-col items-center border-e border-gray-100/50"
          style={{ insetInlineStart: `${index * COLUMN_WIDTH}px`, width: `${COLUMN_WIDTH}px` }}
        >
          <div className="mt-2 text-[10px] font-medium text-gray-400">
            {formatDayMonthShort(day, locale)}
          </div>
        </div>
      ))}
    </>
  );
}

interface FlightRowInput {
  flightList: Record<string, unknown>[];
  direction: 'heen' | 'terug';
  dayIndex: number;
  startTopOffset: number;
  position: number;
  itemStyle: React.CSSProperties;
}

function renderFlightRow({
  flightList,
  direction,
  dayIndex,
  startTopOffset,
  position,
  itemStyle,
}: FlightRowInput) {
  const step = FLIGHT_ITEM_HEIGHT + FLIGHT_ITEM_SPACING;
  return flightList.map((_, index) => (
    <FlightItem
      key={`flight-${direction}-${dayIndex}-${index}`}
      direction={direction}
      index={index}
      topPosition={startTopOffset + index * step}
      leftPosition={position}
      itemStyle={itemStyle}
      totalCount={flightList.length}
    />
  ));
}

function FlightItems({
  day,
  dayIndex,
  flights,
  tripStartDate,
  tripEndDate,
  getPosition,
  itemStyle,
}: FlightItemsProps) {
  const dayStr = toYMD(day);
  const heenFlights = filterFlightsForDay({
    flights,
    dayStr,
    fallbackDate: tripStartDate,
    typeFilter: isHeenFlight,
  });
  const terugFlights = filterFlightsForDay({
    flights,
    dayStr,
    fallbackDate: tripEndDate,
    typeFilter: isTerugFlight,
  });
  const position = getPosition(dayStr);
  const baseTop = 8;
  const step = FLIGHT_ITEM_HEIGHT + FLIGHT_ITEM_SPACING;

  return (
    <div key={`flights-day-${dayIndex}`}>
      {renderFlightRow({
        flightList: heenFlights,
        direction: 'heen',
        dayIndex,
        startTopOffset: baseTop,
        position,
        itemStyle,
      })}
      {renderFlightRow({
        flightList: terugFlights,
        direction: 'terug',
        dayIndex,
        startTopOffset: baseTop + heenFlights.length * step,
        position,
        itemStyle,
      })}
    </div>
  );
}

interface FlightsForDayInput {
  flights: Record<string, unknown>[];
  dayStr: string;
  fallbackDate: string;
  typeFilter: (f: Record<string, unknown>) => boolean;
}

function filterFlightsForDay({
  flights,
  dayStr,
  fallbackDate,
  typeFilter,
}: FlightsForDayInput): Record<string, unknown>[] {
  return (
    flights?.filter((flight) => {
      if (!typeFilter(flight)) {
        return false;
      }
      const flightDate =
        (flight.departure_date as string) || (flight.flight_date as string) || fallbackDate;
      return flightDate ? toYMD(flightDate) === dayStr : false;
    }) || []
  );
}

interface FlightItemInput {
  direction: 'heen' | 'terug';
  index: number;
  topPosition: number;
  leftPosition: number;
  itemStyle: React.CSSProperties;
  totalCount: number;
}

function FlightItem({
  direction,
  index,
  topPosition,
  leftPosition,
  itemStyle,
  totalCount,
}: FlightItemInput) {
  const translate = useTranslations('public.booking.timeline');
  const isHeen = direction === 'heen';
  const icon = isHeen ? '/travel/heenvlucht.png' : '/travel/terugvlucht.png';
  const label = translate(isHeen ? 'outbound' : 'return');
  const suffix = totalCount > 1 ? ` ${index + 1}` : '';

  return (
    <div
      className={`${BASE_ITEM_CLASS} h-auto min-h-[80px]`}
      style={{
        ...itemStyle,
        insetInlineStart: `${leftPosition + 2}px`,
        width: `${COLUMN_WIDTH - 4}px`,
        top: `${topPosition}px`,
      }}
    >
      <TimelineIcon src={icon} alt={translate('flightAlt')} />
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
        return (
          <AccommodationItem
            key={`stay-${index}`}
            accommodation={accommodation}
            getPosition={getPosition}
            itemStyle={itemStyle}
          />
        );
      })}
    </>
  );
}

interface AccommodationItemInput {
  accommodation: BookingAccommodation;
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
}

function nightsOf(accommodation: BookingAccommodation): number {
  return Math.round(
    (new Date(accommodation.check_out_date as string).getTime() -
      new Date(hotelNightStart(accommodation) as string).getTime()) /
      DAY_MS,
  );
}

/** How far the rows under the stays move down, so no grown block is covered. */
function rowShiftFor(accommodations: BookingAccommodation[]): number {
  const grows = accommodations?.some((stay) => stay.upgrade_hotel_name && nightsOf(stay) <= 1);
  return grows ? NARROW_UPGRADE_SHIFT : 0;
}

function AccommodationItem({ accommodation, getPosition, itemStyle }: AccommodationItemInput) {
  const translate = useTranslations('public.booking.timeline');
  const startPos = getPosition(hotelNightStart(accommodation) as string);
  const endPos = getPosition(accommodation.check_out_date as string);
  const width = Math.max(endPos - startPos, COLUMN_WIDTH);
  const nights = nightsOf(accommodation);

  // The block grows for the upgrade hotel, whose name must be read in full.
  const heightClass = accommodation.upgrade_hotel_name ? 'h-auto min-h-20' : 'h-20';

  return (
    <div
      className={`${BASE_ITEM_CLASS} top-32 z-20 ${heightClass}`}
      style={{ ...itemStyle, insetInlineStart: `${startPos + 2}px`, width: `${width - 4}px` }}
    >
      <div className="mb-0.5 flex w-full flex-col items-center">
        <TimelineIcon src="/travel/verblijf.png" alt={translate('stayAlt')} />
        <span
          className={`${accommodation.upgrade_hotel_name ? 'line-clamp-1' : 'line-clamp-2'} text-[9px] font-bold`}
        >
          <bdi>{accommodation.hotel_name || accommodation.city}</bdi>
        </span>
        {accommodation.upgrade_hotel_name && (
          <UpgradeHotelBadge
            hotel={accommodation.upgrade_hotel_name}
            className="mt-0.5 max-w-full px-1 text-[8px] break-words"
          />
        )}
      </div>
      <div className="mt-auto text-[8px] opacity-80">{translate('nights', { count: nights })}</div>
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
  const translate = useTranslations('public.booking.timeline');
  const wording = routeWordingOf(useAppLocale(), translate('unknownCity'));
  const dayStr = toYMD(day);
  const dailyTransports = filterIntercityTransport(transport, dayStr);

  if (dailyTransports.length === 0) {
    return null;
  }

  const position = getPosition(dayStr);

  return (
    <div key={`transport-day-${dayIndex}`}>
      {dailyTransports.map((transportItem, index) => {
        const currentTop =
          TRANSPORT_BASE_TOP + rowShiftFor(accommodations) + index * TRANSPORT_STACK_OFFSET;
        const label = buildTransportLabel(transportItem, accommodations, wording);
        return (
          <TransportItem
            key={`trans-${dayIndex}-${index}`}
            transportItem={transportItem}
            topPosition={currentTop}
            leftPosition={position}
            itemStyle={itemStyle}
            label={label}
          />
        );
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

interface TransportItemInput {
  transportItem: Record<string, unknown>;
  topPosition: number;
  leftPosition: number;
  itemStyle: React.CSSProperties;
  label: string;
}

function TransportItem({
  transportItem,
  topPosition,
  leftPosition,
  itemStyle,
  label,
}: TransportItemInput) {
  const translate = useTranslations('public.booking.timeline');
  return (
    <div
      className={`${BASE_ITEM_CLASS} h-20`}
      style={{
        ...itemStyle,
        insetInlineStart: `${leftPosition + 2}px`,
        width: `${COLUMN_WIDTH - 4}px`,
        top: `${topPosition}px`,
        zIndex: 30,
      }}
    >
      <TimelineIcon
        src={getTransportIconSrc(transportItem)}
        alt={translate('transportAlt')}
        size="medium"
      />
      <span className="line-clamp-3 text-[8px] leading-tight font-bold">{label}</span>
    </div>
  );
}

function ActivityItems({ activities, top, getPosition, itemStyle }: ActivityItemsProps) {
  const umrahActivities = activities?.filter(isUmrahActivity) || [];

  return (
    <>
      {umrahActivities.map((activity, index) => {
        if (!activity.datum) {
          return null;
        }
        return (
          <ActivityItem
            key={`act-${index}`}
            activity={activity}
            top={top}
            getPosition={getPosition}
            itemStyle={itemStyle}
          />
        );
      })}
    </>
  );
}

interface ActivityItemInput {
  top: number;
  activity: Record<string, unknown>;
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
}

function ActivityItem({ activity, top, getPosition, itemStyle }: ActivityItemInput) {
  const translate = useTranslations('public.booking.timeline');
  const position = getPosition(activity.datum as string);
  return (
    <div
      className={`${BASE_ITEM_CLASS} h-20`}
      style={{
        ...itemStyle,
        top: `${top}px`,
        insetInlineStart: `${position + 2}px`,
        width: `${COLUMN_WIDTH - 4}px`,
      }}
    >
      <TimelineIcon src="/travel/umrah.png" alt={translate('umrahAlt')} size="medium" />
      <span className="line-clamp-3 text-[9px] leading-tight font-bold">
        {translate('umrahActivity')}
      </span>
    </div>
  );
}

/* ── Main Component ───────────────────────────────────────────── */

interface TimelineCanvasProps {
  trip: MobileTimelineProps['trip'];
  days: Date[];
  flights: Record<string, unknown>[];
  accommodations: BookingAccommodation[];
  transport: Record<string, unknown>[];
  activities: Record<string, unknown>[];
  getPosition: (dateStr: string | null) => number;
  itemStyle: React.CSSProperties;
  timelineWidth: number;
}

type TimelineItemsGroupProps = Omit<TimelineCanvasProps, 'timelineWidth'>;

function TimelineItemsGroup({
  trip,
  days,
  flights,
  accommodations,
  transport,
  activities,
  getPosition,
  itemStyle,
}: TimelineItemsGroupProps) {
  return (
    <>
      {days.map((day, dayIndex) => (
        <FlightItems
          key={`flight-row-${dayIndex}`}
          day={day}
          dayIndex={dayIndex}
          flights={flights}
          tripStartDate={trip.start_date}
          tripEndDate={trip.end_date}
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
      <ActivityItems
        activities={activities}
        top={ACTIVITY_TOP + rowShiftFor(accommodations)}
        getPosition={getPosition}
        itemStyle={itemStyle}
      />
    </>
  );
}

function TimelineCanvas({
  trip,
  days,
  flights,
  accommodations,
  transport,
  activities,
  getPosition,
  itemStyle,
  timelineWidth,
}: TimelineCanvasProps) {
  const translate = useTranslations('public.booking.timeline');
  const gridStyle = {
    height: `${CONTAINER_HEIGHT + rowShiftFor(accommodations)}px`,
    width: `${timelineWidth}px`,
    minWidth: '100%',
  };
  return (
    <div
      className="no-scrollbar w-full overflow-x-auto"
      tabIndex={0}
      role="region"
      aria-label={translate('regionLabel')}
    >
      <div
        className="relative rounded-xl border border-gray-100/50 bg-yellow-50/20"
        style={gridStyle}
      >
        <TimelineDateHeaders days={days} />
        <TimelineItemsGroup
          trip={trip}
          days={days}
          flights={flights}
          accommodations={accommodations}
          transport={transport}
          activities={activities}
          getPosition={getPosition}
          itemStyle={itemStyle}
        />
      </div>
    </div>
  );
}

export default function MobileTimeline({
  trip,
  days,
  flights,
  accommodations,
  transport,
  activities,
  buttonColor,
}: MobileTimelineProps) {
  const translate = useTranslations('public.booking.timeline');
  const heroText = useTranslations('public.booking.hero');
  const locale = useAppLocale();
  const getPosition = createPositionCalculator(trip.start_date);
  const itemStyle = { backgroundColor: buttonColor || '#b8860b' };
  const timelineWidth = Math.max(days.length * COLUMN_WIDTH, 350);
  const dateRange =
    trip.start_date && trip.end_date
      ? formatBookingDateRange(trip.start_date, trip.end_date, { locale, translate: heroText })
      : '';

  return (
    <div className="mx-4 mb-8 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <h2 className="mb-1 text-lg font-bold">{translate('title')}</h2>
      <p className="mb-6 text-xs text-gray-500">{dateRange}</p>
      <TimelineCanvas
        trip={trip}
        days={days}
        flights={flights}
        accommodations={accommodations}
        transport={transport}
        activities={activities}
        getPosition={getPosition}
        itemStyle={itemStyle}
        timelineWidth={timelineWidth}
      />
    </div>
  );
}
