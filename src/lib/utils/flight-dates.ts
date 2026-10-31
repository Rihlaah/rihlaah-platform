// Date helpers for flight cards. Flight times are local airport times and
// there is no arrival date column, so "arrives next day" is derived from the
// clock times: the routes are eastbound, so an earlier arrival clock time
// means the flight landed after midnight.

const CLOCK_TIME_LENGTH = 5;

function toClockTime(time: string | null | undefined): string {
  return time ? time.slice(0, CLOCK_TIME_LENGTH) : '';
}

/** True when both times exist and the arrival clock time is before the departure. */
export function arrivesNextDay(
  departureTime: string | null | undefined,
  arrivalTime: string | null | undefined,
): boolean {
  const departure = toClockTime(departureTime);
  const arrival = toClockTime(arrivalTime);
  if (!departure || !arrival) {
    return false;
  }
  return arrival < departure;
}
