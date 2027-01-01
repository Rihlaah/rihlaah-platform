'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { formatDayMonthShort } from '@/lib/i18n/format';
import { formatBookingDateRange } from '@/lib/utils/booking-date-text';
import { destinationStayOn, hotelNightStart } from '@/lib/utils/hotel-night';
import UpgradeHotelBadge from '@/components/booking/UpgradeHotelBadge';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useLeftToRight } from '@/hooks/useMoney';

import type { Translate } from '@/lib/i18n/translate';

interface FlightItem {
  flight_type?: string;
  departure_date?: string | null;
  flight_date?: string;
}

interface AccommodationItem {
  check_in_date?: string;
  first_night_date?: string | null;
  check_out_date?: string;
  hotel_name?: string;
  city?: string;
  /** Card #802: set when an upgrade hotel can be booked for this stay. */
  upgrade_hotel_name?: string;
}

interface TransportItem {
  transport_date?: string;
  transport_type?: string;
  route_name?: string;
}

interface ActivityItem {
  name?: string;
  date?: string;
}

interface GridPosition {
  colStart: number;
  colSpan: number;
}

interface TimelineGridProps {
  days: Date[];
  startDate: string;
  endDate: string;
  flights: FlightItem[];
  accommodations: AccommodationItem[];
  transport: TransportItem[];
  activities: ActivityItem[];
  importantDates: Set<string>;
  gridTemplateCols: string;
  headerBackgroundColor?: string | null;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  textColor?: string | null;
  toYMD: (dateInput: string | Date) => string;
  getGridPosition: (
    tripStartStr: string,
    itemDateStr: string,
    itemEndDateStr?: string | null,
  ) => GridPosition;
  isIntercityTransport: (transportItem: TransportItem) => boolean;
  resolveAccCity: (acc: { city?: string; hotel_name?: string } | undefined) => string | null;
}

function DateHeaderColumns({
  days,
  importantDates,
  backgroundColor,
  headerBackgroundColor,
  toYMD,
}: Pick<
  TimelineGridProps,
  'days' | 'importantDates' | 'backgroundColor' | 'headerBackgroundColor' | 'toYMD'
>) {
  const locale = useAppLocale();
  return (
    <>
      {days.map((day, index) => {
        const isLast = index === days.length - 1;
        const dateStr = toYMD(day);
        const isImportant = importantDates.has(dateStr);
        const dayStr = formatDayMonthShort(day, locale);

        return (
          <div
            key={index}
            className="relative flex h-full flex-col items-center pt-2"
            style={{
              backgroundColor: backgroundColor || '#f3f4f6',
              gridRow: '1 / span 5',
              gridColumn: index + 1,
              borderInlineEnd: isLast ? 'none' : `1px solid ${headerBackgroundColor || '#000000'}`,
            }}
          >
            {isImportant && (
              <span className="mb-2 text-sm font-semibold whitespace-nowrap opacity-70">
                {dayStr}
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}

interface FlightCellProps {
  day: Date;
  dayIndex: number;
  flights: FlightItem[];
  startDate: string;
  endDate: string;
  buttonColor?: string | null;
  toYMD: TimelineGridProps['toYMD'];
  getGridPosition: TimelineGridProps['getGridPosition'];
}

function isHeenFlight(flight: FlightItem): boolean {
  return flight.flight_type === 'heen' || flight.flight_type === 'heenreis';
}

function isTerugFlight(flight: FlightItem): boolean {
  return flight.flight_type === 'terug' || flight.flight_type === 'terugreis';
}

interface FlightFilterParams {
  flights: FlightItem[];
  typeCheck: (flight: FlightItem) => boolean;
  fallbackDate: string;
  dayStr: string;
  toYMD: TimelineGridProps['toYMD'];
}

function filterFlightsByDateAndType({
  flights,
  typeCheck,
  fallbackDate,
  dayStr,
  toYMD,
}: FlightFilterParams): FlightItem[] {
  return flights.filter((flight) => {
    if (!typeCheck(flight)) {
      return false;
    }
    const flightDate = flight.departure_date || flight.flight_date || fallbackDate;
    return flightDate ? toYMD(flightDate) === dayStr : false;
  });
}

interface FlightCardProps {
  dayIndex: number;
  flightIndex: number;
  direction: 'heen' | 'terug';
  totalFlights: number;
  buttonColor?: string | null;
}

function FlightCard({
  dayIndex,
  flightIndex,
  direction,
  totalFlights,
  buttonColor,
}: FlightCardProps) {
  const translate = useTranslations('public.booking.timeline');
  const isOutbound = direction === 'heen';
  const iconSrc = isOutbound ? '/travel/heenvlucht.png' : '/travel/terugvlucht.png';
  const label = isOutbound ? translate('outbound') : translate('return');
  const suffix = totalFlights > 1 ? ` ${flightIndex + 1}` : '';

  return (
    <div
      key={`flight-${direction}-${dayIndex}-${flightIndex}`}
      className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
      style={{ backgroundColor: buttonColor || '#000' }}
    >
      <Image
        src={iconSrc}
        alt={translate('flightAlt')}
        width={16}
        height={16}
        className="h-4 w-4 shrink-0 brightness-0 invert"
      />
      <span>
        {label}
        {suffix}
      </span>
    </div>
  );
}

interface DailyFlightsParams {
  flights: FlightItem[];
  startDate: string;
  endDate: string;
  dayStr: string;
  toYMD: TimelineGridProps['toYMD'];
}

function getDailyFlights({ flights, startDate, endDate, dayStr, toYMD }: DailyFlightsParams) {
  const heen = filterFlightsByDateAndType({
    flights,
    typeCheck: isHeenFlight,
    fallbackDate: startDate,
    dayStr,
    toYMD,
  });
  const terug = filterFlightsByDateAndType({
    flights,
    typeCheck: isTerugFlight,
    fallbackDate: endDate,
    dayStr,
    toYMD,
  });
  return { heen, terug };
}

function FlightCardList({
  flights,
  dayIndex,
  direction,
  buttonColor,
}: {
  flights: FlightItem[];
  dayIndex: number;
  direction: 'heen' | 'terug';
  buttonColor?: string | null;
}) {
  return flights.map((_flight, i) => (
    <FlightCard
      key={`${direction}-${i}`}
      dayIndex={dayIndex}
      flightIndex={i}
      direction={direction}
      totalFlights={flights.length}
      buttonColor={buttonColor}
    />
  ));
}

function FlightsRowCell({
  day,
  dayIndex,
  flights,
  startDate,
  endDate,
  buttonColor,
  toYMD,
  getGridPosition,
}: FlightCellProps) {
  const dayStr = toYMD(day);
  const daily = getDailyFlights({ flights, startDate, endDate, dayStr, toYMD });
  const pos = startDate ? getGridPosition(startDate, dayStr) : { colStart: 1, colSpan: 1 };

  return (
    <div
      key={`flights-day-${dayIndex}`}
      className="relative"
      style={{ gridColumn: `${pos.colStart} / span 1`, gridRow: '2' }}
    >
      <div className="flex flex-col gap-1">
        <FlightCardList
          flights={daily.heen}
          dayIndex={dayIndex}
          direction="heen"
          buttonColor={buttonColor}
        />
        <FlightCardList
          flights={daily.terug}
          dayIndex={dayIndex}
          direction="terug"
          buttonColor={buttonColor}
        />
      </div>
    </div>
  );
}

interface AccommodationCellProps {
  acc: AccommodationItem;
  index: number;
  startDate: string;
  buttonColor?: string | null;
  getGridPosition: TimelineGridProps['getGridPosition'];
}

// The grid columns of a stay. An early landing can put the first night before the trip starts, and
// the grid begins on that day.
function stayPosition(
  acc: AccommodationItem,
  startDate: string,
  getGridPosition: TimelineGridProps['getGridPosition'],
): GridPosition {
  if (!startDate) {
    return { colStart: 1, colSpan: 1 };
  }
  const firstNight = hotelNightStart(acc) as string;
  const from = firstNight < startDate ? startDate : firstNight;
  return getGridPosition(startDate, from, acc.check_out_date);
}

function AccommodationCell({
  acc,
  index,
  startDate,
  buttonColor,
  getGridPosition,
}: AccommodationCellProps) {
  const translate = useTranslations('public.booking.timeline');
  const isolate = useLeftToRight();
  const firstNight = hotelNightStart(acc);
  if (!firstNight) {
    return null;
  }
  const pos = stayPosition(acc, startDate, getGridPosition);

  const start = new Date(firstNight);
  const end = new Date(acc.check_out_date || firstNight);
  const nights = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

  return (
    <div
      key={`stay-${index}`}
      className="relative z-10 mx-2 my-1 flex cursor-default items-start gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight text-white shadow-sm transition-all hover:scale-[1.02]"
      style={{
        gridColumn: `${pos.colStart} / span ${pos.colSpan}`,
        gridRow: '3',
        backgroundColor: buttonColor || '#000',
      }}
    >
      <div className="mt-0.5 shrink-0">
        <Image
          src="/travel/verblijf.png"
          alt={translate('stayAlt')}
          width={16}
          height={16}
          className="h-4 w-4 brightness-0 invert"
        />
      </div>
      <div className="flex flex-col">
        <span className="font-bold">
          {translate('stayIn', { hotel: isolate(acc.hotel_name ?? '') })}
        </span>
        <span className="font-medium opacity-90">{translate('nights', { count: nights })}</span>
        <UpgradeHotelBadge
          hotel={acc.upgrade_hotel_name}
          className="mt-1.5 self-start px-2 py-0.5 text-xs"
        />
      </div>
    </div>
  );
}

interface TransportCellProps {
  day: Date;
  dayIndex: number;
  transport: TransportItem[];
  accommodations: AccommodationItem[];
  startDate: string;
  buttonColor?: string | null;
  toYMD: TimelineGridProps['toYMD'];
  getGridPosition: TimelineGridProps['getGridPosition'];
  isIntercityTransport: TimelineGridProps['isIntercityTransport'];
  resolveAccCity: TimelineGridProps['resolveAccCity'];
}

interface RouteText {
  translate: Translate;
  isolate: (text: string) => string;
}

function buildTransportRouteLabel(
  trans: TransportItem,
  { accommodations, resolveAccCity }: Pick<TransportCellProps, 'accommodations' | 'resolveAccCity'>,
  { translate, isolate }: RouteText,
): string {
  const transDateStr = String(trans.transport_date).substring(0, 10);

  const originAcc = accommodations.find(
    (acc) => acc.check_out_date && String(acc.check_out_date).substring(0, 10) === transDateStr,
  );
  const destAcc = destinationStayOn(accommodations, transDateStr);

  const fromCity = resolveAccCity(originAcc);
  const toCity = resolveAccCity(destAcc);

  if (fromCity && toCity) {
    return translate('tripFromTo', { from: isolate(fromCity), to: isolate(toCity) });
  }

  const cleanedRoute = (trans.route_name || '')
    .replace(/Station\s+/gi, '')
    .replace(/\s*>\s*/g, ' → ')
    .replace(/Hotel\s+/gi, '');
  const parts = cleanedRoute.split(/→/);
  const rawFrom = parts[0]?.trim() || translate('startFallback');
  const rawTo = parts[1]?.trim() || translate('endFallback');
  return translate('tripFromTo', {
    from: isolate(fromCity || rawFrom),
    to: isolate(toCity || rawTo),
  });
}

function resolveTransportIconSource(transportType?: string): string {
  const isTrain = transportType && transportType.toLowerCase() === 'trein';
  return isTrain ? '/travel/trein.png' : '/travel/bus.png';
}

interface TransportCardProps {
  dayIndex: number;
  transportIndex: number;
  routeLabel: string;
  iconSrc: string;
  buttonColor?: string | null;
}

function TransportCard({
  dayIndex,
  transportIndex,
  routeLabel,
  iconSrc,
  buttonColor,
}: TransportCardProps) {
  const translate = useTranslations('public.booking.timeline');
  return (
    <div
      key={`trans-${dayIndex}-${transportIndex}`}
      className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
      style={{ backgroundColor: buttonColor || '#000' }}
    >
      <Image
        src={iconSrc}
        alt={translate('transportAlt')}
        width={16}
        height={16}
        className="h-4 w-4 shrink-0 brightness-0 invert"
      />
      <span>{routeLabel}</span>
    </div>
  );
}

function TransportRowCell({
  day,
  dayIndex,
  transport,
  accommodations,
  startDate,
  buttonColor,
  toYMD,
  getGridPosition,
  isIntercityTransport,
  resolveAccCity,
}: TransportCellProps) {
  const translate = useTranslations('public.booking.timeline');
  const isolate = useLeftToRight();
  const dayStr = toYMD(day);
  const dailyTransports = transport.filter(
    (item) =>
      item.transport_date && isIntercityTransport(item) && toYMD(item.transport_date) === dayStr,
  );

  if (dailyTransports.length === 0) {
    return null;
  }

  const pos = startDate ? getGridPosition(startDate, dayStr) : { colStart: 1, colSpan: 1 };

  return (
    <div
      key={`transport-day-${dayIndex}`}
      className="relative"
      style={{ gridColumn: `${pos.colStart} / span 1`, gridRow: '4' }}
    >
      <div className="flex flex-col gap-1">
        {dailyTransports.map((trans, i) => (
          <TransportCard
            key={`trans-${i}`}
            dayIndex={dayIndex}
            transportIndex={i}
            routeLabel={buildTransportRouteLabel(
              trans,
              { accommodations, resolveAccCity },
              { translate, isolate },
            )}
            iconSrc={resolveTransportIconSource(trans.transport_type)}
            buttonColor={buttonColor}
          />
        ))}
      </div>
    </div>
  );
}

interface ActivityCellProps {
  act: ActivityItem;
  index: number;
  startDate: string;
  buttonColor?: string | null;
  getGridPosition: TimelineGridProps['getGridPosition'];
}

function UmrahActivityCell({
  act,
  index,
  startDate,
  buttonColor,
  getGridPosition,
}: ActivityCellProps) {
  const translate = useTranslations('public.booking.timeline');
  if (!act.date) {
    return null;
  }
  const pos = startDate ? getGridPosition(startDate, act.date) : { colStart: 1, colSpan: 1 };

  return (
    <div
      key={`act-${index}`}
      className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
      style={{
        gridColumn: `${pos.colStart} / span 1`,
        gridRow: '5',
        backgroundColor: buttonColor || '#000',
      }}
    >
      <Image
        src="/travel/umrah.png"
        alt={translate('umrahAlt')}
        width={16}
        height={16}
        className="h-4 w-4 shrink-0 brightness-0 invert"
      />
      <span>{translate('umrahActivity')}</span>
    </div>
  );
}

interface TimelineHeaderSectionProps {
  startDate: string;
  endDate: string;
  textColor?: string | null;
}

function TimelineHeaderSection({ startDate, endDate, textColor }: TimelineHeaderSectionProps) {
  const translate = useTranslations('public.booking.timeline');
  const rangeText = useTranslations('public.booking.hero');
  const locale = useAppLocale();
  const hasDateRange = startDate && endDate;
  const subtitle = hasDateRange
    ? formatBookingDateRange(startDate, endDate, { locale, translate: rangeText })
    : translate('dateUnavailable');

  return (
    <div className="mb-8">
      <h2 className="mb-1 text-2xl font-bold" style={{ color: textColor || '#1f2937' }}>
        {translate('title')}
      </h2>
      <p className="text-sm font-medium text-gray-500">{subtitle}</p>
    </div>
  );
}

function TimelineEmptyState() {
  const translate = useTranslations('public.booking.timeline');
  return (
    <div className="flex h-64 w-full items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50">
      <span className="font-medium text-gray-400">{translate('noDate')}</span>
    </div>
  );
}

type FlightsRowProps = Pick<
  TimelineGridProps,
  'days' | 'flights' | 'startDate' | 'endDate' | 'buttonColor' | 'toYMD' | 'getGridPosition'
>;

function FlightsRow({
  days,
  flights,
  startDate,
  endDate,
  buttonColor,
  toYMD,
  getGridPosition,
}: FlightsRowProps) {
  return (
    <>
      {days.map((day, dayIndex) => (
        <FlightsRowCell
          key={`flights-row-${dayIndex}`}
          day={day}
          dayIndex={dayIndex}
          flights={flights}
          startDate={startDate}
          endDate={endDate}
          buttonColor={buttonColor}
          toYMD={toYMD}
          getGridPosition={getGridPosition}
        />
      ))}
    </>
  );
}

type TransportRowProps = Pick<
  TimelineGridProps,
  | 'days'
  | 'transport'
  | 'accommodations'
  | 'startDate'
  | 'buttonColor'
  | 'toYMD'
  | 'getGridPosition'
  | 'isIntercityTransport'
  | 'resolveAccCity'
>;

function TransportRow(props: TransportRowProps) {
  return (
    <>
      {props.days.map((day, dayIndex) => (
        <TransportRowCell
          key={`transport-row-${dayIndex}`}
          day={day}
          dayIndex={dayIndex}
          transport={props.transport}
          accommodations={props.accommodations}
          startDate={props.startDate}
          buttonColor={props.buttonColor}
          toYMD={props.toYMD}
          getGridPosition={props.getGridPosition}
          isIntercityTransport={props.isIntercityTransport}
          resolveAccCity={props.resolveAccCity}
        />
      ))}
    </>
  );
}

function AccommodationCells({
  accommodations,
  startDate,
  buttonColor,
  getGridPosition,
}: {
  accommodations: AccommodationItem[];
  startDate: string;
  buttonColor?: string | null;
  getGridPosition: TimelineGridProps['getGridPosition'];
}) {
  return accommodations.map((acc, i) => (
    <AccommodationCell
      key={`acc-${i}`}
      acc={acc}
      index={i}
      startDate={startDate}
      buttonColor={buttonColor}
      getGridPosition={getGridPosition}
    />
  ));
}

function UmrahActivityCells({
  activities,
  startDate,
  buttonColor,
  getGridPosition,
}: {
  activities: ActivityItem[];
  startDate: string;
  buttonColor?: string | null;
  getGridPosition: TimelineGridProps['getGridPosition'];
}) {
  return activities.map((act, i) => (
    <UmrahActivityCell
      key={`umrah-${i}`}
      act={act}
      index={i}
      startDate={startDate}
      buttonColor={buttonColor}
      getGridPosition={getGridPosition}
    />
  ));
}

type TimelineGridContentProps = Omit<TimelineGridProps, 'textColor' | 'activities'> & {
  umrahActivities: ActivityItem[];
};

function buildGridStyle(props: TimelineGridContentProps): React.CSSProperties {
  // Card #802: the stay row grows when a stay also names its upgrade hotel.
  const hasUpgrade = props.accommodations.some((acc) => acc.upgrade_hotel_name);
  return {
    gridTemplateColumns: props.gridTemplateCols,
    gridTemplateRows: hasUpgrade
      ? '40px 80px minmax(80px, auto) repeat(2, 80px)'
      : '40px repeat(4, 80px)',
    borderInlineStart: `1px solid ${props.headerBackgroundColor || '#000000'}`,
  };
}

function TimelineGridContent(props: TimelineGridContentProps) {
  return (
    <div className="w-full">
      <div className="grid w-full" style={buildGridStyle(props)}>
        <DateHeaderColumns
          days={props.days}
          importantDates={props.importantDates}
          backgroundColor={props.backgroundColor}
          headerBackgroundColor={props.headerBackgroundColor}
          toYMD={props.toYMD}
        />
        <FlightsRow
          days={props.days}
          flights={props.flights}
          startDate={props.startDate}
          endDate={props.endDate}
          buttonColor={props.buttonColor}
          toYMD={props.toYMD}
          getGridPosition={props.getGridPosition}
        />
        <AccommodationCells
          accommodations={props.accommodations}
          startDate={props.startDate}
          buttonColor={props.buttonColor}
          getGridPosition={props.getGridPosition}
        />
        <TransportRow
          days={props.days}
          transport={props.transport}
          accommodations={props.accommodations}
          startDate={props.startDate}
          buttonColor={props.buttonColor}
          toYMD={props.toYMD}
          getGridPosition={props.getGridPosition}
          isIntercityTransport={props.isIntercityTransport}
          resolveAccCity={props.resolveAccCity}
        />
        <UmrahActivityCells
          activities={props.umrahActivities}
          startDate={props.startDate}
          buttonColor={props.buttonColor}
          getGridPosition={props.getGridPosition}
        />
      </div>
    </div>
  );
}

export default function TimelineGrid(props: TimelineGridProps) {
  const { days, activities, startDate, endDate, textColor, ...gridContentProps } = props;
  const umrahActivities = activities.filter(
    (activity) => activity.name && activity.name.toLowerCase().includes('umrah'),
  );

  return (
    <div className="mb-12 w-full rounded-[32px] border border-gray-100/50 bg-white p-10 shadow-sm">
      <TimelineHeaderSection startDate={startDate} endDate={endDate} textColor={textColor} />
      {days.length > 0 ? (
        <TimelineGridContent
          days={days}
          startDate={startDate}
          endDate={endDate}
          umrahActivities={umrahActivities}
          {...gridContentProps}
        />
      ) : (
        <TimelineEmptyState />
      )}
    </div>
  );
}
