'use client';

import { dateOnlyToNoonUtc } from '@/lib/utils/time-zone/date-only';
import { gmtLabel } from '@/lib/utils/time-zone/gmt-label';
import { isStorableTimeZone } from '@/lib/utils/time-zone/storable-time-zone';
import TimeZoneSelect from '@/components/time-zone/TimeZoneSelect';

interface FlightZoneFieldProps {
  end: 'departure' | 'arrival';
  /** `airports.time_zone` of the chosen airport; null/undefined when it has none. */
  airportZone: string | null | undefined;
  /** The zone chosen for this end of the flight ('' = nothing chosen). */
  value: string;
  /** Departure date (YYYY-MM-DD) of the segment; the labels use its offsets. */
  date: string | null | undefined;
  onChange: (zone: string) => void;
}

const END_LABEL = { departure: 'vertrek', arrival: 'aankomst' } as const;

/**
 * Time zone of one end of a flight. The airport's own zone is used and only
 * named; when the airport has none, the organiser picks the zone (card #681).
 */
export default function FlightZoneField({
  end,
  airportZone,
  value,
  date,
  onChange,
}: FlightZoneFieldProps) {
  const label = `Tijdzone ${END_LABEL[end]}`;
  if (isStorableTimeZone(airportZone)) {
    const instant = (date ? dateOnlyToNoonUtc(date) : null) ?? new Date();
    return (
      <p className="text-sm text-gray-600" data-testid="flight-zone-from-airport">
        {label}: {gmtLabel(airportZone, instant)} (van de luchthaven)
      </p>
    );
  }
  return (
    <div>
      <TimeZoneSelect
        id={`flight-time-zone-${end}`}
        label={label}
        placeholder="Kies tijdzone"
        value={value}
        date={date}
        onChange={onChange}
      />
      <p className="mt-1 text-sm text-gray-600">Deze luchthaven heeft nog geen tijdzone.</p>
    </div>
  );
}
