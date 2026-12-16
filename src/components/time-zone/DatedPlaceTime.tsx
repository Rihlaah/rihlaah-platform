'use client';

import { describePlaceTime } from '@/lib/utils/time-zone/place-time';
import { useDeviceTimeZone } from '@/hooks/useDeviceTimeZone';

import PlaceTime from './PlaceTime';

interface DatedPlaceTimeProps {
  /** Calendar day of the event, YYYY-MM-DD. */
  date: string;
  /** Formats a calendar day the way the screen shows dates ("05-12-2026"). */
  formatDateLabel: (date: string) => string;
  /** Clock time at the place; nothing is shown after the date without one. */
  time: string | null | undefined;
  /** IANA zone of the place; null for old data (the stored date and time are shown). */
  zone: string | null | undefined;
  /** Text between the date and the time. */
  separator?: string;
}

/**
 * "05-12-2026 14:00": the day and the time on the viewer's device clock, for
 * hotel check-in/out and transfers. The day can differ from the stored day.
 */
export default function DatedPlaceTime({
  date,
  formatDateLabel,
  time,
  zone,
  separator = ' ',
}: DatedPlaceTimeProps) {
  const deviceZone = useDeviceTimeZone();
  const viewDate = describePlaceTime({ date, time, zone, deviceZone }).date;
  return (
    <span data-testid="dated-place-time">
      {formatDateLabel(viewDate)}
      {time ? (
        <>
          {separator}
          <PlaceTime date={date} time={time} zone={zone} />
        </>
      ) : null}
    </span>
  );
}
