import PlaceTime from './PlaceTime';

interface DatedPlaceTimeProps {
  /** Calendar day of the event at its place, YYYY-MM-DD. */
  date: string;
  /** Formats a calendar day the way the screen shows dates ("05-12-2026"). */
  formatDateLabel: (date: string) => string;
  /** Clock time at the place; nothing is shown after the date without one. */
  time: string | null | undefined;
  /** IANA zone of the place; null for old data. */
  zone: string | null | undefined;
  /** Text between the date and the time. */
  separator?: string;
}

/**
 * "05-12-2026 14:00": the day and the time at the place, for hotel
 * check-in/out and transfers. The same values as the edit form and the exports.
 */
export default function DatedPlaceTime({
  date,
  formatDateLabel,
  time,
  zone,
  separator = ' ',
}: DatedPlaceTimeProps) {
  return (
    <span data-testid="dated-place-time">
      {formatDateLabel(date)}
      {time ? (
        <>
          {separator}
          <PlaceTime time={time} zone={zone} />
        </>
      ) : null}
    </span>
  );
}
