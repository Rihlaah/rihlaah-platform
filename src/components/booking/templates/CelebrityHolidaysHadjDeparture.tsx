'use client';

import { formatBookingDateNumeric } from '@/lib/utils/booking-date-text';
import {
  type AirlineLogo,
  airlineLogoOf,
  CHH_TEXT_LABELS,
  textByLabel,
} from '@/lib/utils/celebrity-hadj-template-content';
import { arrivalDateOf } from '@/lib/utils/flight-dates';
import { journeyDurationMinutes } from '@/lib/utils/flight-journey';
import AirportTime from '@/components/time-zone/AirportTime';

import { CHH_ASSETS, CHH_COLORS } from './CelebrityHolidaysHadjTheme';
import {
  AankomstIcon,
  GoldPlanePill,
  SectionHeading,
  VertrekIcon,
} from './CelebrityHolidaysHadjUi';

import type { TripTextItem } from '@/lib/booking-settings/trip-text-items';

export interface TemplateFlightItem {
  flight_type?: string;
  departure_date?: string | null;
  flight_date?: string;
  departure_time?: string;
  arrival_time?: string;
  /** IANA zone of the departure airport; null for rows from before card #681. */
  departure_time_zone?: string | null;
  /** IANA zone of the arrival airport; null for rows from before card #681. */
  arrival_time_zone?: string | null;
  departure_airport?: string;
  arrival_airport?: string;
  /** The departure airport row (card #757), for its three-letter code. */
  departure_airport_ref?: { city?: string | null; iata_code?: string | null } | null;
  arrival_airport_ref?: { city?: string | null; iata_code?: string | null } | null;
  /** The airline's IATA code (card #757), for picking its logo. */
  airline_ref?: { iata_code?: string | null } | null;
  airline?: string;
  leg_order?: number;
  [key: string]: unknown;
}

interface CelebrityHolidaysHadjDepartureProps {
  tripName: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  flights: TemplateFlightItem[];
  /** The labelled texts of the trip (card #757): the flight duration texts. */
  texts?: TripTextItem[];
}

function isOutbound(flight: TemplateFlightItem): boolean {
  return flight.flight_type === 'heen' || flight.flight_type === 'heenreis';
}

function directionLegs(flights: TemplateFlightItem[], outbound: boolean): TemplateFlightItem[] {
  return flights
    .filter((flight) => isOutbound(flight) === outbound)
    .sort((legA, legB) => (legA.leg_order ?? 0) - (legB.leg_order ?? 0));
}

// The reference site prints a flight duration ("10u 45m") between the legs
// (spec §7). It is measured with the zones of both airports (card #681): a
// journey with an unknown zone, or without a date, omits the duration rather
// than showing a wrong one.
function computeDurationLabel(legs: TemplateFlightItem[]): string | null {
  const minutesElapsed = journeyDurationMinutes(legs);
  if (minutesElapsed === null || minutesElapsed <= 0) {
    return null;
  }
  const hours = Math.floor(minutesElapsed / 60);
  const minutes = minutesElapsed % 60;
  return `${hours}u ${minutes.toString().padStart(2, '0')}m`;
}

// Dotted / dashed rules are the muted body-text color at ~40% opacity.
const DOTTED_LINE_COLOR = `${CHH_COLORS.muted}66`;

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

// "Airport: AMS": the airport's three-letter code (card #757); without a code, the short text of
// the legacy column as before.
function airportLine(
  airportRef: { iata_code?: string | null } | null | undefined,
  legacyText: string | undefined,
): string | undefined {
  const label = airportRef?.iata_code || shortAirportLabel(legacyText);
  return label ? `Airport: ${label}` : undefined;
}

// A stopover is named by its airport's city, then its IATA code, then the
// short form of the legacy text column (card #601).
function stopoverName(leg: TemplateFlightItem): string | undefined {
  const airport = leg.arrival_airport_ref;
  return airport?.city || airport?.iata_code || shortAirportLabel(leg.arrival_airport) || undefined;
}

// "(Via Jeddah)", "(Via Jeddah, Riyadh)" or "(Nonstop)". Every leg but the
// last ends at a stopover; an unnamed one never yields an empty "Via".
export function stopoverLabel(legs: TemplateFlightItem[]): string {
  if (legs.length <= 1) {
    return '(Nonstop)';
  }
  const names = legs.slice(0, -1).map(stopoverName).filter(Boolean);
  return names.length > 0 ? `(Via ${names.join(', ')})` : '(Met overstap)';
}

// Date list item on the reference (card #206): gold plane pill + 20px / 500
// date, right-aligned, 5px bottom padding, and a 1px dashed rule under
// every item but the last.
function DateRow({
  direction,
  date,
  divider = false,
}: {
  direction: 'outbound' | 'return';
  date: string;
  divider?: boolean;
}) {
  return (
    <li
      className="flex items-center gap-2 pb-[5px] sm:justify-end"
      style={divider ? { borderBottom: `1px dashed ${DOTTED_LINE_COLOR}` } : undefined}
    >
      <GoldPlanePill direction={direction} className="h-[17px] w-[28px]" />
      <span
        className="text-[18px] leading-[24px] font-medium md:text-[20px] md:leading-[27px]"
        style={{ color: CHH_COLORS.dark }}
      >
        {formatBookingDateNumeric(date)}
      </span>
    </li>
  );
}

// Grid row 1: Vertrek label | airline logo | Aankomst label. Every cell is
// explicitly placed via col-start/row-start (rather than relying on
// document-order auto-placement) so a missing sibling cell never shifts
// this row out of alignment.
function AirlineMark({ logo }: { logo: AirlineLogo }) {
  if (logo.kind === 'name') {
    return (
      <span className="text-[13px] font-medium" style={{ color: CHH_COLORS.dark }}>
        {logo.name}
      </span>
    );
  }
  // Plain <img>, not next/image: the SVG logo is a static file and next/image's
  // optimizer rejects SVG sources unless dangerouslyAllowSVG is set in
  // next.config.ts, which is outside this template's allowed paths.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logo.src} alt={logo.alt} width={144} height={40} className="h-10 w-auto" />
  );
}

function LegLabelsRow({ logo }: { logo: AirlineLogo }) {
  return (
    <>
      <div className="col-start-1 row-start-1 flex items-center gap-1.5">
        <VertrekIcon />
        <span
          className="text-[11px] whitespace-nowrap md:text-[13px]"
          style={{ color: CHH_COLORS.muted }}
        >
          Vertrek
        </span>
      </div>
      <div className="col-start-2 row-start-1 flex justify-center">
        <AirlineMark logo={logo} />
      </div>
      <div className="col-start-3 row-start-1 flex items-center justify-end gap-1.5">
        <AankomstIcon />
        <span
          className="text-[11px] whitespace-nowrap md:text-[13px]"
          style={{ color: CHH_COLORS.muted }}
        >
          Aankomst
        </span>
      </div>
    </>
  );
}

interface LegTime {
  /** Calendar day of this time at its airport (YYYY-MM-DD). */
  date: string;
  time: string | undefined;
  /** IANA zone of the airport; null for rows from before card #681. */
  zone: string | null | undefined;
}

// A clock time of the airport with a muted airport-time line (contract 2.3); `--:--`
// when the flight has no time yet.
function LegTimeCell({ leg }: { leg: LegTime }) {
  if (!leg.time) {
    return <>--:--</>;
  }
  return (
    <AirportTime
      date={leg.date}
      time={leg.time}
      zone={leg.zone}
      className="block"
      showZoneLine={false}
    />
  );
}

// The live theme's gold aeroplane between the two dashed lines.
function ConnectorPlane() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a static SVG, like the airline logo
    <img
      src={`${CHH_ASSETS}/flight-connector.svg`}
      alt=""
      width={22}
      height={10}
      className="h-auto w-[25px] shrink-0"
    />
  );
}

// Grid row 2: departure time | dotted connector + plane | arrival time, all
// vertically centered onto the same baseline by the grid's `items-center`.
function LegTimesRow({ departure, arrival }: { departure: LegTime; arrival: LegTime }) {
  return (
    <>
      <div
        className="col-start-1 row-start-2 text-left text-[16px] font-medium md:text-[17px]"
        style={{ color: CHH_COLORS.dark }}
      >
        <LegTimeCell leg={departure} />
      </div>
      <div className="col-start-2 row-start-2 flex items-center gap-1.5">
        <span
          className="h-0 flex-1 border-t border-dashed"
          style={{ borderColor: DOTTED_LINE_COLOR }}
        />
        <ConnectorPlane />
        <span
          className="h-0 flex-1 border-t border-dashed"
          style={{ borderColor: DOTTED_LINE_COLOR }}
        />
      </div>
      <div
        className="col-start-3 row-start-2 text-right text-[16px] font-medium md:text-[17px]"
        style={{ color: CHH_COLORS.dark }}
      >
        <LegTimeCell leg={arrival} />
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
  /** The ready text, for example "Airport: AMS". */
  departureAirport?: string;
  arrivalAirport?: string;
  durationText: string;
  legDate: string;
}) {
  return (
    <>
      <div
        className="col-start-1 row-start-3 truncate text-left text-[13px] font-medium md:text-[12px] md:font-normal"
        style={{ color: CHH_COLORS.muted }}
      >
        {departureAirport}
      </div>
      <div className="col-start-2 row-start-3 flex flex-col items-center gap-0.5 text-center">
        <div
          className="max-w-full text-[10px] font-medium break-words md:text-[12px] md:font-normal"
          style={{ color: CHH_COLORS.muted }}
        >
          {durationText}
        </div>
        <div
          className="text-[12px] leading-none font-medium whitespace-nowrap"
          style={{ color: CHH_COLORS.dark }}
        >
          {formatBookingDateNumeric(legDate)}
        </div>
      </div>
      <div
        className="col-start-3 row-start-3 truncate text-right text-[13px] font-medium md:text-[12px] md:font-normal"
        style={{ color: CHH_COLORS.muted }}
      >
        {arrivalAirport}
      </div>
    </>
  );
}

// One leg's flight detail: a tightly aligned 3-column x 3-row grid (spec
// §7's "Flight/date card structure"), assembled from the three row
// components above.
function FlightLegCard(props: {
  legs: TemplateFlightItem[];
  legDate: string;
  /** The trip's own duration text for this leg; else it is computed. */
  durationOverride: string | null;
}) {
  const { legs, legDate, durationOverride } = props;
  if (legs.length === 0) {
    return null;
  }
  // A segment without its own date departs on the date of the card.
  const datedLegs = legs.map((leg) => ({ ...leg, departure_date: leg.departure_date || legDate }));
  const first = datedLegs[0];
  const last = datedLegs[datedLegs.length - 1];
  const viaLabel = stopoverLabel(legs);
  const durationLabel = computeDurationLabel(datedLegs);
  const computedText = durationLabel ? `${durationLabel} ${viaLabel}` : viaLabel;
  const durationText = durationOverride ?? computedText;

  // The airport columns (1 & 3) get 2x the middle column's share so a name
  // like "Amsterdam" doesn't hit `truncate`'s ellipsis the way it did under
  // equal thirds -- `minmax(0, Nfr)` on every column (the same safety net
  // Tailwind's own grid-cols-3 uses) keeps this from ever forcing the card
  // wider than its container.
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)] items-center gap-x-3 gap-y-2">
      <LegLabelsRow logo={airlineLogoOf(first)} />
      <LegTimesRow
        departure={{
          date: first.departure_date,
          time: first.departure_time,
          zone: first.departure_time_zone,
        }}
        arrival={{
          date: arrivalDateOf(last) ?? first.departure_date,
          time: last.arrival_time,
          zone: last.arrival_time_zone,
        }}
      />
      <LegAirportsRow
        departureAirport={airportLine(first.departure_airport_ref, first.departure_airport)}
        arrivalAirport={airportLine(last.arrival_airport_ref, last.arrival_airport)}
        durationText={durationText}
        legDate={legDate}
      />
    </div>
  );
}

// Bottom-zone grid: the two legs side by side on >=sm, separated by a
// vertical hairline; stacked with no divider on mobile. Each leg's date is
// its first segment's own departure date, falling back to the trip-level
// date shown above (outbound -> startDate, return -> endDate).
function FlightLegsGrid({
  flights,
  startDate,
  endDate,
  texts,
}: {
  flights: TemplateFlightItem[];
  startDate: string;
  endDate: string;
  texts?: TripTextItem[];
}) {
  const outboundLegs = directionLegs(flights, true);
  const returnLegs = directionLegs(flights, false);

  if (outboundLegs.length === 0 && returnLegs.length === 0) {
    return null;
  }
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_1px_1fr] sm:items-stretch">
      <FlightLegCard
        legs={outboundLegs}
        legDate={outboundLegs[0]?.departure_date || startDate}
        durationOverride={textByLabel(texts, CHH_TEXT_LABELS.flightDurationOutbound)}
      />
      <div className="hidden sm:block" style={{ backgroundColor: CHH_COLORS.hairline }} />
      <FlightLegCard
        legs={returnLegs}
        legDate={returnLegs[0]?.departure_date || endDate}
        durationOverride={textByLabel(texts, CHH_TEXT_LABELS.flightDurationReturn)}
      />
    </div>
  );
}

// Top zone of the reference "Vertrekdatum" card (card #206): white, 44px
// padding, 10px radius, a 9px gold right border, a 26px / 700 title, then
// the trip name (24px / 500, wrapping in its own ~half-width column) with
// "N dagen" underneath, and the two dates in a list on the right. Mobile
// (card #234): 30px 20px padding, 5px border, 18px title, 16px copy.
function SelectedPeriodCard(props: CelebrityHolidaysHadjDepartureProps) {
  return (
    <div
      className="relative z-10 rounded-[10px] border-r-[5px] bg-white px-5 py-[30px] md:border-r-[9px] md:p-[44px]"
      style={{ borderColor: CHH_COLORS.gold, boxShadow: '0px 4px 90px 10px rgba(0,0,0,0.05)' }}
    >
      <h5
        className="text-[18px] leading-[1.1] font-bold md:text-[26px]"
        style={{ color: CHH_COLORS.dark }}
      >
        Je geselecteerde &lsquo;umrah periode
      </h5>
      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:justify-between">
        <div className="sm:w-[47%]">
          <div
            className="text-[16px] leading-[24px] font-medium md:text-[24px] md:leading-[27px]"
            style={{ color: CHH_COLORS.dark }}
          >
            {props.tripName}
          </div>
          <p
            className="mt-[2px] text-[16px] leading-[24px] md:text-[18px] md:leading-[27px]"
            style={{ color: CHH_COLORS.dark }}
          >
            {props.durationDays} dagen
          </p>
        </div>
        <ul className="sm:w-[47%]">
          <DateRow direction="outbound" date={props.startDate} divider />
          <DateRow direction="return" date={props.endDate} />
        </ul>
      </div>
    </div>
  );
}

// The white card sits proud of a light-greige flight strip whose top edge
// tucks 9px behind it (negative margin), so the two read as one seamed band.
// Mobile: 30px 20px padding and a 10px bottom radius (card #234).
function FlightStrip(props: CelebrityHolidaysHadjDepartureProps) {
  if (props.flights.length === 0) {
    return null;
  }
  return (
    <div
      className="-mt-[9px] rounded-b-[10px] px-5 py-[30px] md:rounded-b-[20px] md:px-10 md:pt-[45px] md:pb-[35px]"
      style={{ backgroundColor: CHH_COLORS.creamPale }}
    >
      <FlightLegsGrid
        flights={props.flights}
        startDate={props.startDate}
        endDate={props.endDate}
        texts={props.texts}
      />
    </div>
  );
}

// Card #207: the "Andere reisdata" list that used to follow the card is
// gone -- the reference shows only the selected period.
export default function CelebrityHolidaysHadjDeparture(props: CelebrityHolidaysHadjDepartureProps) {
  return (
    <section>
      <SectionHeading spacing={30}>1. Vertrekdatum</SectionHeading>
      <SelectedPeriodCard {...props} />
      <FlightStrip {...props} />
    </section>
  );
}
