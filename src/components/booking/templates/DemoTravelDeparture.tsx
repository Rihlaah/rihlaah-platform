'use client';

import { DT_ASSETS, DT_COLORS } from './DemoTravelTheme';
import {
  AankomstIcon,
  formatEuro,
  GoldPlanePill,
  SectionHeading,
  VertrekIcon,
} from './DemoTravelUi';

export interface TemplateFlightItem {
  flight_type?: string;
  flight_date?: string;
  departure_time?: string;
  arrival_time?: string;
  departure_airport?: string;
  arrival_airport?: string;
  leg_order?: number;
  [key: string]: unknown;
}

export interface SiblingTrip {
  slug: string;
  tripName: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  minPrice: number | null;
}

interface DemoTravelDepartureProps {
  tripName: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  flights: TemplateFlightItem[];
  siblingTrips: SiblingTrip[];
  orgSlug: string;
}

function isOutbound(flight: TemplateFlightItem): boolean {
  return flight.flight_type === 'heen' || flight.flight_type === 'heenreis';
}

function formatTime(time: string | undefined): string {
  if (!time) {
    return '--:--';
  }
  return time.slice(0, 5);
}

function directionLegs(flights: TemplateFlightItem[], outbound: boolean): TemplateFlightItem[] {
  return flights
    .filter((flight) => isOutbound(flight) === outbound)
    .sort((legA, legB) => (legA.leg_order ?? 0) - (legB.leg_order ?? 0));
}

// The reference site prints a flight duration ("10u 45m") between the legs
// (spec §7). We only have times-of-day, not full timestamps, so this is a
// same-day approximation: a leg that appears to cross midnight (or has an
// unparsable time) simply omits the duration rather than showing a wrong one.
function computeDurationLabel(
  departureTime: string | undefined,
  arrivalTime: string | undefined,
): string | null {
  const start = formatTime(departureTime);
  const end = formatTime(arrivalTime);
  if (start === '--:--' || end === '--:--') {
    return null;
  }
  const [startHour, startMinute] = start.split(':').map(Number);
  const [endHour, endMinute] = end.split(':').map(Number);
  if ([startHour, startMinute, endHour, endMinute].some(Number.isNaN)) {
    return null;
  }
  const minutesElapsed = endHour * 60 + endMinute - (startHour * 60 + startMinute);
  if (minutesElapsed <= 0) {
    return null;
  }
  const hours = Math.floor(minutesElapsed / 60);
  const minutes = minutesElapsed % 60;
  return `${hours}u ${minutes.toString().padStart(2, '0')}m`;
}

// Dotted leader lines are the muted body-text color at ~40% opacity (spec's
// "1px dotted #6A6965 at ~40% opacity").
const DOTTED_LINE_COLOR = `${DT_COLORS.muted}66`;

// Airport strings sometimes carry a " - <full name>" suffix (e.g.
// "Amsterdam - Amsterdam Airport Schiphol"); the flight-leg grid only has
// room for the short form. `truncate` on the caller is a guard for
// anything still too long after this split.
function shortAirportLabel(airport: string | undefined): string | undefined {
  if (!airport) {
    return undefined;
  }
  return airport.split(' - ')[0];
}

// Top-zone date row: a dotted leader line (hidden on mobile, where dates
// stack below the title instead) stretching up to a right-aligned gold
// plane pill + date.
function DateRow({ direction, date }: { direction: 'outbound' | 'return'; date: string }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className="hidden h-0 flex-1 border-t border-dotted sm:inline-block"
        style={{ borderColor: DOTTED_LINE_COLOR }}
      />
      <span className="flex shrink-0 items-center gap-2">
        <GoldPlanePill direction={direction} className="h-[14px] w-[23px]" />
        <span className="text-[18px] font-medium" style={{ color: DT_COLORS.dark }}>
          {date}
        </span>
      </span>
    </div>
  );
}

// Grid row 1: Vertrek label | airline logo | Aankomst label. Every cell is
// explicitly placed via col-start/row-start (rather than relying on
// document-order auto-placement) so a missing sibling cell never shifts
// this row out of alignment.
function LegLabelsRow() {
  return (
    <>
      <div className="col-start-1 row-start-1 flex items-center gap-1.5">
        <VertrekIcon />
        <span className="text-[13px] whitespace-nowrap" style={{ color: DT_COLORS.muted }}>
          Vertrek
        </span>
      </div>
      <div className="col-start-2 row-start-1 flex justify-center">
        {/* Plain <img>, not next/image: these are static SVGs and next/image's
            optimizer rejects SVG sources unless dangerouslyAllowSVG is set in
            next.config.ts, which is outside this template's allowed paths. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${DT_ASSETS}/logo-saudia.svg`}
          alt="Saudi Arabian Airlines"
          width={144}
          height={40}
          className="h-10 w-auto"
        />
      </div>
      <div className="col-start-3 row-start-1 flex items-center justify-end gap-1.5">
        <AankomstIcon />
        <span className="text-[13px] whitespace-nowrap" style={{ color: DT_COLORS.muted }}>
          Aankomst
        </span>
      </div>
    </>
  );
}

// Grid row 2: departure time | dotted connector + plane | arrival time, all
// vertically centered onto the same baseline by the grid's `items-center`.
function LegTimesRow({
  departureTime,
  arrivalTime,
}: {
  departureTime: string;
  arrivalTime: string;
}) {
  return (
    <>
      <div
        className="col-start-1 row-start-2 text-left text-[17px] font-medium"
        style={{ color: DT_COLORS.dark }}
      >
        {departureTime}
      </div>
      <div className="col-start-2 row-start-2 flex items-center gap-1.5">
        <span
          className="h-0 flex-1 border-t border-dotted"
          style={{ borderColor: DOTTED_LINE_COLOR }}
        />
        <GoldPlanePill direction="outbound" className="h-[8px] w-[14px]" />
        <span
          className="h-0 flex-1 border-t border-dotted"
          style={{ borderColor: DOTTED_LINE_COLOR }}
        />
      </div>
      <div
        className="col-start-3 row-start-2 text-right text-[17px] font-medium"
        style={{ color: DT_COLORS.dark }}
      >
        {arrivalTime}
      </div>
    </>
  );
}

// Grid row 3: departure airport | duration + leg date | arrival airport.
function LegAirportsRow({
  departureAirport,
  arrivalAirport,
  durationText,
  legDate,
}: {
  departureAirport?: string;
  arrivalAirport?: string;
  durationText: string;
  legDate: string;
}) {
  return (
    <>
      <div
        className="col-start-1 row-start-3 truncate text-left text-[12px]"
        style={{ color: DT_COLORS.muted }}
      >
        {departureAirport && `Airport: ${shortAirportLabel(departureAirport)}`}
      </div>
      <div className="col-start-2 row-start-3 flex flex-col items-center gap-0.5 text-center">
        <div className="text-[12px] whitespace-nowrap" style={{ color: DT_COLORS.muted }}>
          {durationText}
        </div>
        <div className="text-[13px] font-bold whitespace-nowrap" style={{ color: DT_COLORS.dark }}>
          {legDate}
        </div>
      </div>
      <div
        className="col-start-3 row-start-3 truncate text-right text-[12px]"
        style={{ color: DT_COLORS.muted }}
      >
        {arrivalAirport && `Airport: ${shortAirportLabel(arrivalAirport)}`}
      </div>
    </>
  );
}

// One leg's flight detail: a tightly aligned 3-column x 3-row grid (spec
// §7's "Flight/date card structure"), assembled from the three row
// components above.
function FlightLegCard({ legs, legDate }: { legs: TemplateFlightItem[]; legDate: string }) {
  if (legs.length === 0) {
    return null;
  }
  const first = legs[0];
  const last = legs[legs.length - 1];
  const viaLabel = legs.length > 1 ? `(Via ${legs[0].arrival_airport ?? 'overstap'})` : '(Nonstop)';
  const durationLabel = computeDurationLabel(first.departure_time, last.arrival_time);
  const durationText = durationLabel ? `${durationLabel} ${viaLabel}` : viaLabel;

  // The airport columns (1 & 3) get 2x the middle column's share so a name
  // like "Amsterdam" doesn't hit `truncate`'s ellipsis the way it did under
  // equal thirds -- `minmax(0, Nfr)` on every column (the same safety net
  // Tailwind's own grid-cols-3 uses) keeps this from ever forcing the card
  // wider than its container.
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)] items-center gap-x-3 gap-y-2">
      <LegLabelsRow />
      <LegTimesRow
        departureTime={formatTime(first.departure_time)}
        arrivalTime={formatTime(last.arrival_time)}
      />
      <LegAirportsRow
        departureAirport={first.departure_airport}
        arrivalAirport={last.arrival_airport}
        durationText={durationText}
        legDate={legDate}
      />
    </div>
  );
}

// Bottom-zone grid: the two legs side by side on >=sm, separated by a
// vertical hairline; stacked with no divider on mobile. Each leg's date is
// the same trip-level date already shown above (outbound -> startDate,
// return -> endDate).
function FlightLegsGrid({
  flights,
  startDate,
  endDate,
}: {
  flights: TemplateFlightItem[];
  startDate: string;
  endDate: string;
}) {
  const outboundLegs = directionLegs(flights, true);
  const returnLegs = directionLegs(flights, false);

  if (outboundLegs.length === 0 && returnLegs.length === 0) {
    return null;
  }
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_1px_1fr] sm:items-stretch">
      <FlightLegCard legs={outboundLegs} legDate={startDate} />
      <div className="hidden sm:block" style={{ backgroundColor: DT_COLORS.hairline }} />
      <FlightLegCard legs={returnLegs} legDate={endDate} />
    </div>
  );
}

// The reference site's two-tone "Vertrekdatum" card (spec §4/§7): a white
// top zone (trip name + outbound/return dates) that reads as its OWN
// rounded card -- shadow, gold accent bar on its right edge, proud of what
// sits beneath it -- stacked over a separate light-greige card for the two
// flight legs, whose top edge tucks ~10px behind the white card (a negative
// margin pulls it up) so the two read as one seamed band rather than one
// flush block.
function SelectedPeriodCard(props: DemoTravelDepartureProps) {
  const hasFlights = props.flights.length > 0;
  return (
    <div>
      <div
        className="relative z-10 overflow-hidden rounded-[20px] p-6"
        style={{
          backgroundColor: DT_COLORS.white,
          boxShadow: '0px 0px 93px 10px rgba(0,0,0,0.051)',
        }}
      >
        <div
          className="absolute top-0 right-0 h-full w-2"
          style={{ backgroundColor: DT_COLORS.gold }}
        />
        <div className="flex flex-col gap-5 pr-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
          <div className="shrink-0">
            <div className="text-[18px] font-bold" style={{ color: DT_COLORS.dark }}>
              Je geselecteerde &lsquo;umrah periode
            </div>
            <div
              className="mt-1 text-[22px] font-medium sm:text-[24px]"
              style={{ color: DT_COLORS.dark }}
            >
              {props.tripName}
            </div>
            <div className="mt-1 text-sm" style={{ color: DT_COLORS.muted }}>
              {props.durationDays} dagen
            </div>
          </div>
          {/* Gold 28x17 date-pill plane icons, mirrored per direction (spec §4/§5). */}
          <div className="flex flex-col gap-2 sm:min-w-0 sm:flex-1">
            <DateRow direction="outbound" date={props.startDate} />
            <DateRow direction="return" date={props.endDate} />
          </div>
        </div>
      </div>
      {hasFlights && (
        <div className="-mt-[10px] rounded-b-[20px] p-5" style={{ backgroundColor: '#F5F2E8' }}>
          <FlightLegsGrid
            flights={props.flights}
            startDate={props.startDate}
            endDate={props.endDate}
          />
        </div>
      )}
    </div>
  );
}

function SiblingTripCard({ trip, orgSlug }: { trip: SiblingTrip; orgSlug: string }) {
  return (
    <a
      href={`/book/${orgSlug}/${trip.slug}`}
      className="block rounded-[10px] bg-white p-4 transition-shadow"
      style={{ boxShadow: '0px 0px 93px 10px rgba(0,0,0,0.051)' }}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-sm font-bold" style={{ color: DT_COLORS.dark }}>
            {trip.tripName}
          </div>
          <div className="mt-1 text-xs opacity-60" style={{ color: DT_COLORS.dark }}>
            {trip.durationDays} dagen · {trip.startDate} — {trip.endDate}
          </div>
        </div>
        {trip.minPrice !== null && trip.minPrice > 0 && (
          <div className="text-right whitespace-nowrap">
            <span className="text-xs opacity-60" style={{ color: DT_COLORS.dark }}>
              v.a.{' '}
            </span>
            <span className="font-bold" style={{ color: DT_COLORS.dark }}>
              € {formatEuro(trip.minPrice)}
            </span>
          </div>
        )}
      </div>
    </a>
  );
}

function SiblingTripsList({ trips, orgSlug }: { trips: SiblingTrip[]; orgSlug: string }) {
  if (trips.length === 0) {
    return null;
  }
  return (
    <div className="mt-6">
      <div className="mb-3 text-sm font-bold" style={{ color: DT_COLORS.dark }}>
        Andere reisdata
      </div>
      <div className="space-y-3">
        {trips.map((trip) => (
          <SiblingTripCard key={trip.slug} trip={trip} orgSlug={orgSlug} />
        ))}
      </div>
    </div>
  );
}

export default function DemoTravelDeparture(props: DemoTravelDepartureProps) {
  return (
    <section>
      <SectionHeading>1. Vertrekdatum</SectionHeading>
      <SelectedPeriodCard {...props} />
      <SiblingTripsList trips={props.siblingTrips} orgSlug={props.orgSlug} />
    </section>
  );
}
