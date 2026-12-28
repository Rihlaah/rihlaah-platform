'use client';

import { useTranslations } from 'next-intl';

import { hasPlaceZone, placeClockTime } from '@/lib/utils/time-zone/place-time';

interface PlaceTimeProps {
  /** Clock time at the place (HH:mm or HH:mm:ss). */
  time: string | null | undefined;
  /** IANA zone of the place; null for old data (no "local time" line). */
  zone?: string | null;
  /** Optional deadline on the same day, in the same zone. */
  deadlineTime?: string | null;
  className?: string;
}

/**
 * A trip time on the clock of its place, whatever the zone of the viewer, with
 * a muted "(local time)" line below it (card #832).
 */
export default function PlaceTime({ time, zone, deadlineTime, className }: PlaceTimeProps) {
  const translate = useTranslations('trips.timeZone');
  return (
    <span className={className} data-testid="place-time">
      <bdi dir="ltr" data-testid="place-time-value">
        {placeClockTime(time)}
      </bdi>
      {deadlineTime ? (
        <span className="block text-xs text-gray-600" data-testid="place-time-deadline">
          {translate('deadline', { time: placeClockTime(deadlineTime) })}
        </span>
      ) : null}
      {time && hasPlaceZone(zone) ? (
        <span className="block text-xs font-normal text-gray-600" data-testid="place-time-line">
          {translate('placeTime')}
        </span>
      ) : null}
    </span>
  );
}
