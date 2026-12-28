'use client';

import { useTranslations } from 'next-intl';

import { arrivalDateOf, arrivalDayOffset, type FlightEnds } from '@/lib/utils/flight-dates';
import { formatDayOffset } from '@/lib/utils/time-zone/flight-timing';
import AirportTime from '@/components/time-zone/AirportTime';

interface FlightEndTimeProps {
  flight: FlightEnds;
  end: 'departure' | 'arrival';
  className?: string;
}

/**
 * One end of a flight segment: the clock time of that airport with a muted
 * "local time at the airport" line (contract 2.3, "as on a ticket"). The arrival end also marks a flight
 * that lands on another day than it departed ("+1 dag", contract 2.6).
 */
export default function FlightEndTime({ flight, end, className }: FlightEndTimeProps) {
  const translate = useTranslations('trips.timeZone');
  if (end === 'departure') {
    return (
      <AirportTime
        date={flight.departure_date ?? ''}
        time={flight.departure_time}
        zone={flight.departure_time_zone}
        className={className}
      />
    );
  }
  const dayOffset = arrivalDayOffset(flight);
  return (
    <span className={className}>
      <AirportTime
        date={arrivalDateOf(flight) ?? ''}
        time={flight.arrival_time}
        zone={flight.arrival_time_zone}
        className="block"
      />
      {dayOffset !== 0 ? (
        <sup
          className="ms-0.5 text-xs font-semibold text-yellow-700"
          data-testid="flight-day-offset"
        >
          <bdi>{formatDayOffset(dayOffset, translate)}</bdi>
        </sup>
      ) : null}
    </span>
  );
}
