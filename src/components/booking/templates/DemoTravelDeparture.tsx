'use client';

import { PlaneLanding, PlaneTakeoff } from 'lucide-react';

import { DT_COLORS } from './DemoTravelTheme';
import { formatEuro, PlaneIcon, SectionHeading } from './DemoTravelUi';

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

function FlightColumn({ label, time, airport }: { label: string; time: string; airport?: string }) {
  return (
    <div className="flex flex-col items-center">
      <span
        className="text-[10px] tracking-wide uppercase opacity-60"
        style={{ color: DT_COLORS.dark }}
      >
        {label}
      </span>
      <span className="text-lg font-bold" style={{ color: DT_COLORS.dark }}>
        {time}
      </span>
      {airport && (
        <span className="text-[10px] opacity-60" style={{ color: DT_COLORS.dark }}>
          Airport: {airport}
        </span>
      )}
    </div>
  );
}

function FlightSegment({ legs }: { legs: TemplateFlightItem[] }) {
  if (legs.length === 0) {
    return null;
  }
  const first = legs[0];
  const last = legs[legs.length - 1];
  const viaLabel = legs.length > 1 ? `(Via ${legs[0].arrival_airport ?? 'overstap'})` : '(Nonstop)';

  return (
    <div className="flex flex-1 items-center justify-center gap-4 px-4 py-3 sm:gap-6">
      <FlightColumn
        label="Vertrek"
        time={formatTime(first.departure_time)}
        airport={first.departure_airport}
      />
      <div className="flex flex-col items-center">
        <PlaneIcon className="h-5 w-5" />
        <span
          className="text-[10px] whitespace-nowrap opacity-70"
          style={{ color: DT_COLORS.dark }}
        >
          {viaLabel}
        </span>
        {first.flight_date && (
          <span className="text-[10px] opacity-60" style={{ color: DT_COLORS.dark }}>
            {first.flight_date}
          </span>
        )}
      </div>
      <FlightColumn
        label="Aankomst"
        time={formatTime(last.arrival_time)}
        airport={last.arrival_airport}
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
      className="mt-4 flex flex-col divide-y rounded-xl border sm:flex-row sm:divide-x sm:divide-y-0"
      style={{ backgroundColor: DT_COLORS.cream, borderColor: DT_COLORS.goldLight }}
    >
      <FlightSegment legs={outboundLegs} />
      <FlightSegment legs={returnLegs} />
    </div>
  );
}

function SelectedPeriodCard(props: DemoTravelDepartureProps) {
  return (
    <div
      className="rounded-xl border-l-4 bg-white p-5 shadow-sm"
      style={{ borderLeftColor: DT_COLORS.gold }}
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
        <div className="space-y-1 text-right text-sm" style={{ color: DT_COLORS.dark }}>
          <div className="flex items-center justify-end gap-2">
            <PlaneTakeoff className="h-4 w-4" style={{ color: DT_COLORS.gold }} />
            <span>{props.startDate}</span>
          </div>
          <div className="flex items-center justify-end gap-2">
            <PlaneLanding className="h-4 w-4" style={{ color: DT_COLORS.gold }} />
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
      className="block rounded-xl border bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
      style={{ borderColor: DT_COLORS.goldLight }}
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
