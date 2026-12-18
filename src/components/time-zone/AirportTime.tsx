'use client';

import { useTranslations } from 'next-intl';

import { describeAirportTime } from '@/lib/utils/time-zone/airport-time';

interface AirportTimeProps {
  /** Calendar day of the time at its airport, YYYY-MM-DD. */
  date: string;
  /** Clock time at the airport (HH:mm or HH:mm:ss). */
  time: string | null | undefined;
  /** IANA zone of the airport; null for old data (no explanation line). */
  zone: string | null | undefined;
  className?: string;
  /** False leaves out the muted "airport time (GMT…)" line, for a design that does not show it. */
  showZoneLine?: boolean;
}

/**
 * A flight time "as on a ticket": the clock of the airport, with a small
 * muted line that names the offset of that airport.
 */
export default function AirportTime({
  date,
  time,
  zone,
  className,
  showZoneLine = true,
}: AirportTimeProps) {
  const translate = useTranslations('trips.timeZone');
  const view = describeAirportTime({ date, time, zone, translate });
  return (
    <span className={className} data-testid="airport-time">
      <bdi dir="ltr" data-testid="airport-time-value">
        {view.time}
      </bdi>
      {showZoneLine && view.zoneLine ? (
        <span className="block text-xs font-normal text-gray-600" data-testid="airport-time-line">
          {view.zoneLine}
        </span>
      ) : null}
    </span>
  );
}
