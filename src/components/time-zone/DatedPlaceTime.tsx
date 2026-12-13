'use client';

import PlaceTime from './PlaceTime';

interface DatedPlaceTimeProps {
  /** Calendar day of the event, YYYY-MM-DD. */
  date: string;
  /** The date as the screen formats it ("05-12-2026"). */
  dateLabel: string;
  /** Clock time at the place; nothing is shown after the date without one. */
  time: string | null | undefined;
  /** IANA zone of the place; null for old data (no badge, as before). */
  zone: string | null | undefined;
  /** Text between the date and the time. */
  separator?: string;
}

/**
 * "05-12-2026 14:00 GMT+3": a date followed by the time of the place with its
 * GMT badge (contract 2.3), for hotel check-in/out and transfers.
 */
export default function DatedPlaceTime({
  date,
  dateLabel,
  time,
  zone,
  separator = ' ',
}: DatedPlaceTimeProps) {
  return (
    <span data-testid="dated-place-time">
      {dateLabel}
      {time ? (
        <>
          {separator}
          <PlaceTime date={date} time={time} zone={zone} />
        </>
      ) : null}
    </span>
  );
}
