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

function FlightDetailRow({
  icon,
  label,
  time,
  airport,
}: {
  icon: React.ReactNode;
  label: string;
  time: string;
  airport?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {icon}
      <span className="text-sm font-bold" style={{ color: DT_COLORS.dark }}>
        {label} {time}
      </span>
      {airport && (
        <span className="text-xs opacity-60" style={{ color: DT_COLORS.dark }}>
          Airport: {airport}
        </span>
      )}
    </div>
  );
}

function AirlineRow({
  durationLabel,
  viaLabel,
  flightDate,
}: {
  durationLabel: string | null;
  viaLabel: string;
  flightDate?: string;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      {/* Plain <img>, not next/image: these are static SVGs and next/image's
          optimizer rejects SVG sources unless dangerouslyAllowSVG is set in
          next.config.ts, which is outside this template's allowed paths. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${DT_ASSETS}/logo-saudia.svg`}
        alt="Saudi Arabian Airlines"
        width={72}
        height={20}
        className="h-5 w-auto"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${DT_ASSETS}/flight-connector.svg`}
        alt=""
        aria-hidden="true"
        width={22}
        height={10}
        className="h-2.5 w-auto opacity-70"
      />
      <span className="text-xs opacity-70" style={{ color: DT_COLORS.dark }}>
        {durationLabel ? `${durationLabel} ${viaLabel}` : viaLabel}
      </span>
      {flightDate && (
        <span className="ml-auto text-xs opacity-60" style={{ color: DT_COLORS.dark }}>
          {flightDate}
        </span>
      )}
    </div>
  );
}

// One leg's mini flight-card: Vertrek row -> Aankomst row -> solid divider ->
// airline logo + connector + duration + date (spec §7's "Flight/date card
// structure").
function FlightLegCard({ legs }: { legs: TemplateFlightItem[] }) {
  if (legs.length === 0) {
    return null;
  }
  const first = legs[0];
  const last = legs[legs.length - 1];
  const viaLabel = legs.length > 1 ? `(Via ${legs[0].arrival_airport ?? 'overstap'})` : '(Nonstop)';
  const durationLabel = computeDurationLabel(first.departure_time, last.arrival_time);

  return (
    <div className="flex-1 px-4 py-4">
      <FlightDetailRow
        icon={<VertrekIcon />}
        label="Vertrek"
        time={formatTime(first.departure_time)}
        airport={first.departure_airport}
      />
      <div className="mt-2">
        <FlightDetailRow
          icon={<AankomstIcon />}
          label="Aankomst"
          time={formatTime(last.arrival_time)}
          airport={last.arrival_airport}
        />
      </div>
      <div className="my-3 border-t" style={{ borderColor: DT_COLORS.hairline }} />
      <AirlineRow
        durationLabel={durationLabel}
        viaLabel={viaLabel}
        flightDate={first.flight_date}
      />
    </div>
  );
}

function FlightStrip({ flights }: { flights: TemplateFlightItem[] }) {
  const outboundLegs = directionLegs(flights, true);
  const returnLegs = directionLegs(flights, false);

  if (outboundLegs.length === 0 && returnLegs.length === 0) {
    return null;
  }
  return (
    <div
      className="mt-4 flex flex-col divide-y divide-[#0000001A] rounded-[10px] bg-white sm:flex-row sm:divide-x sm:divide-y-0"
      style={{ boxShadow: '0px 0px 93px 10px rgba(0,0,0,0.051)' }}
    >
      <FlightLegCard legs={outboundLegs} />
      <FlightLegCard legs={returnLegs} />
    </div>
  );
}

function SelectedPeriodCard(props: DemoTravelDepartureProps) {
  return (
    <div
      className="rounded-[10px] bg-white p-5"
      style={{ boxShadow: '0px 0px 93px 10px rgba(0,0,0,0.051)' }}
    >
      <div className="text-sm font-bold" style={{ color: DT_COLORS.dark }}>
        Je geselecteerde &lsquo;umrah periode
      </div>
      <div className="mt-3 flex items-start justify-between gap-4">
        <div>
          <div className="font-bold" style={{ color: DT_COLORS.dark }}>
            {props.tripName}
          </div>
          <div className="mt-1 text-xs opacity-60" style={{ color: DT_COLORS.dark }}>
            {props.durationDays} dagen
          </div>
        </div>
        {/* Gold 28x17 date-pill plane icons, mirrored per direction (spec §4/§5). */}
        <div className="space-y-1 text-right text-sm" style={{ color: DT_COLORS.dark }}>
          <div className="flex items-center justify-end gap-2">
            <GoldPlanePill direction="outbound" className="h-[14px] w-[23px]" />
            <span>{props.startDate}</span>
          </div>
          <div className="flex items-center justify-end gap-2">
            <GoldPlanePill direction="return" className="h-[14px] w-[23px]" />
            <span>{props.endDate}</span>
          </div>
        </div>
      </div>
      <FlightStrip flights={props.flights} />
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
