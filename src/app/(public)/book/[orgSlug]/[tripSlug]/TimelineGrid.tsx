'use client';

import Image from 'next/image';

interface FlightItem {
  flight_type?: string;
  flight_date?: string;
}

interface AccommodationItem {
  check_in_date?: string;
  check_out_date?: string;
  hotel_name?: string;
  city?: string;
}

interface TransportItem {
  transport_date?: string;
  transport_type?: string;
  route_name?: string;
}

interface ActivityItem {
  naam?: string;
  datum?: string;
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
  return (
    <>
      {days.map((day, index) => {
        const isLast = index === days.length - 1;
        const dateStr = toYMD(day);
        const isImportant = importantDates.has(dateStr);
        const dayStr = day
          .toLocaleDateString('nl-NL', { day: '2-digit', month: 'short' })
          .toLowerCase();

        return (
          <div
            key={index}
            className="relative flex h-full flex-col items-center pt-2"
            style={{
              backgroundColor: backgroundColor || '#f3f4f6',
              gridRow: '1 / span 5',
              gridColumn: index + 1,
              borderRight: isLast ? 'none' : `1px solid ${headerBackgroundColor || '#000000'}`,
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

  const dailyHeenFlights = flights.filter((flight) => {
    if (flight.flight_type !== 'heen' && flight.flight_type !== 'heenreis') {
      return false;
    }
    const flightDate = flight.flight_date || startDate;
    return flightDate ? toYMD(flightDate) === dayStr : false;
  });

  const dailyTerugFlights = flights.filter((flight) => {
    if (flight.flight_type !== 'terug' && flight.flight_type !== 'terugreis') {
      return false;
    }
    const flightDate = flight.flight_date || endDate;
    return flightDate ? toYMD(flightDate) === dayStr : false;
  });

  const pos = startDate ? getGridPosition(startDate, dayStr) : { colStart: 1, colSpan: 1 };

  return (
    <div
      key={`flights-day-${dayIndex}`}
      className="relative"
      style={{ gridColumn: `${pos.colStart} / span 1`, gridRow: '2' }}
    >
      <div className="flex flex-col gap-1">
        {dailyHeenFlights.map((_flight, i) => (
          <div
            key={`flight-heen-${dayIndex}-${i}`}
            className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
            style={{ backgroundColor: buttonColor || '#000' }}
          >
            <Image
              src="/travel/heenvlucht.png"
              alt="Vlucht"
              width={16}
              height={16}
              className="h-4 w-4 shrink-0 brightness-0 invert"
            />
            <span>Heenvlucht{dailyHeenFlights.length > 1 ? ` ${i + 1}` : ''}</span>
          </div>
        ))}
        {dailyTerugFlights.map((_flight, i) => (
          <div
            key={`flight-terug-${dayIndex}-${i}`}
            className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
            style={{ backgroundColor: buttonColor || '#000' }}
          >
            <Image
              src="/travel/terugvlucht.png"
              alt="Vlucht"
              width={16}
              height={16}
              className="h-4 w-4 shrink-0 brightness-0 invert"
            />
            <span>Terugvlucht{dailyTerugFlights.length > 1 ? ` ${i + 1}` : ''}</span>
          </div>
        ))}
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

function AccommodationCell({
  acc,
  index,
  startDate,
  buttonColor,
  getGridPosition,
}: AccommodationCellProps) {
  if (!acc.check_in_date) {
    return null;
  }
  const pos = startDate
    ? getGridPosition(startDate, acc.check_in_date, acc.check_out_date)
    : { colStart: 1, colSpan: 1 };

  const start = new Date(acc.check_in_date);
  const end = new Date(acc.check_out_date || acc.check_in_date);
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
          alt="Verblijf"
          width={16}
          height={16}
          className="h-4 w-4 brightness-0 invert"
        />
      </div>
      <div className="flex flex-col">
        <span className="font-bold">Verblijf in {acc.hotel_name}</span>
        <span className="font-medium opacity-90">{nights} nachten</span>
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

function buildTransportRouteLabel(
  trans: TransportItem,
  accommodations: AccommodationItem[],
  resolveAccCity: TimelineGridProps['resolveAccCity'],
): string {
  const transDateStr = String(trans.transport_date).substring(0, 10);

  const originAcc = accommodations.find(
    (acc) =>
      acc.check_out_date && String(acc.check_out_date).substring(0, 10) === transDateStr,
  );
  const destAcc = accommodations.find(
    (acc) =>
      acc.check_in_date && String(acc.check_in_date).substring(0, 10) === transDateStr,
  );

  const fromCity = resolveAccCity(originAcc);
  const toCity = resolveAccCity(destAcc);

  if (fromCity && toCity) {
    return `Reis van ${fromCity} naar ${toCity}`;
  }

  const cleanedRoute = (trans.route_name || '')
    .replace(/Station\s+/gi, '')
    .replace(/\s*>\s*/g, ' → ')
    .replace(/Hotel\s+/gi, '');
  const parts = cleanedRoute.split(/→/);
  const rawFrom = parts[0]?.trim() || 'Start';
  const rawTo = parts[1]?.trim() || 'Eind';
  return `Reis van ${fromCity || rawFrom} naar ${toCity || rawTo}`;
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
        {dailyTransports.map((trans, i) => {
          const routeLabel = buildTransportRouteLabel(trans, accommodations, resolveAccCity);
          const iconSrc =
            trans.transport_type && trans.transport_type.toLowerCase() === 'trein'
              ? '/travel/trein.png'
              : '/travel/bus.png';

          return (
            <div
              key={`trans-${dayIndex}-${i}`}
              className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
              style={{ backgroundColor: buttonColor || '#000' }}
            >
              <Image
                src={iconSrc}
                alt="Transport"
                width={16}
                height={16}
                className="h-4 w-4 shrink-0 brightness-0 invert"
              />
              <span>{routeLabel}</span>
            </div>
          );
        })}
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
  if (!act.datum) {
    return null;
  }
  const pos = startDate ? getGridPosition(startDate, act.datum) : { colStart: 1, colSpan: 1 };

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
        alt="Umrah"
        width={16}
        height={16}
        className="h-4 w-4 shrink-0 brightness-0 invert"
      />
      <span>Verrichten van de Umrah</span>
    </div>
  );
}

export default function TimelineGrid({
  days,
  startDate,
  endDate,
  flights,
  accommodations,
  transport,
  activities,
  importantDates,
  gridTemplateCols,
  headerBackgroundColor,
  backgroundColor,
  buttonColor,
  textColor,
  toYMD,
  getGridPosition,
  isIntercityTransport,
  resolveAccCity,
}: TimelineGridProps) {
  const umrahActivities = activities.filter(
    (activity) => activity.naam && activity.naam.toLowerCase().includes('umrah'),
  );

  return (
    <div className="mb-12 w-full rounded-[32px] border border-gray-100/50 bg-white p-10 shadow-sm">
      <div className="mb-8">
        <h2 className="mb-1 text-2xl font-bold" style={{ color: textColor || '#1f2937' }}>
          Zo ziet uw reis eruit
        </h2>
        <p className="text-sm font-medium text-gray-500">
          {startDate && endDate ? (
            <>
              {new Date(startDate).toLocaleDateString('nl-NL', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}{' '}
              t/m{' '}
              {new Date(endDate).toLocaleDateString('nl-NL', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </>
          ) : (
            'Datum niet beschikbaar'
          )}
        </p>
      </div>

      {days.length > 0 ? (
        <div className="w-full">
          <div
            className="grid w-full"
            style={{
              gridTemplateColumns: gridTemplateCols,
              gridTemplateRows: '40px repeat(4, 80px)',
              borderLeft: `1px solid ${headerBackgroundColor || '#000000'}`,
            }}
          >
            <DateHeaderColumns
              days={days}
              importantDates={importantDates}
              backgroundColor={backgroundColor}
              headerBackgroundColor={headerBackgroundColor}
              toYMD={toYMD}
            />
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
            {accommodations.map((acc, i) => (
              <AccommodationCell
                key={`acc-${i}`}
                acc={acc}
                index={i}
                startDate={startDate}
                buttonColor={buttonColor}
                getGridPosition={getGridPosition}
              />
            ))}
            {days.map((day, dayIndex) => (
              <TransportRowCell
                key={`transport-row-${dayIndex}`}
                day={day}
                dayIndex={dayIndex}
                transport={transport}
                accommodations={accommodations}
                startDate={startDate}
                buttonColor={buttonColor}
                toYMD={toYMD}
                getGridPosition={getGridPosition}
                isIntercityTransport={isIntercityTransport}
                resolveAccCity={resolveAccCity}
              />
            ))}
            {umrahActivities.map((act, i) => (
              <UmrahActivityCell
                key={`umrah-${i}`}
                act={act}
                index={i}
                startDate={startDate}
                buttonColor={buttonColor}
                getGridPosition={getGridPosition}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="flex h-64 w-full items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50">
          <span className="font-medium text-gray-400">Geen datum beschikbaar</span>
        </div>
      )}
    </div>
  );
}
