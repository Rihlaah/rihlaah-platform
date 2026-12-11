// Card #683: the registration window of a season is typed in Amsterdam civil time
// ("2027-04-10T18:00") and stored as an instant. Only these two functions know the zone.

const TIME_ZONE = 'Europe/Amsterdam';
const MILLISECONDS_PER_MINUTE = 60_000;
const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

function partsOf(instant: Date): Record<string, string> {
  const parts: Record<string, string> = {};
  for (const part of FORMAT.formatToParts(instant)) {
    parts[part.type] = part.value;
  }
  return parts;
}

/** "2027-04-10T18:00" as Amsterdam shows it at this instant. */
export function instantToAmsterdamLocal(instant: string): string {
  const parts = partsOf(new Date(instant));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function localAsUtcMilliseconds(local: string): number {
  const match = LOCAL_PATTERN.exec(local);
  if (!match) {
    throw new Error(`Not a local date time: ${local}`);
  }
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  return Date.UTC(year, month - 1, day, hour, minute);
}

function offsetMinutesAt(instant: Date): number {
  const shown = localAsUtcMilliseconds(instantToAmsterdamLocal(instant.toISOString()));
  const exact = Math.floor(instant.getTime() / MILLISECONDS_PER_MINUTE) * MILLISECONDS_PER_MINUTE;
  return (shown - exact) / MILLISECONDS_PER_MINUTE;
}

/** The instant (ISO, UTC) at which Amsterdam clocks show this local time. */
export function amsterdamLocalToInstant(local: string): string {
  const wanted = localAsUtcMilliseconds(local);
  const firstGuess = wanted - offsetMinutesAt(new Date(wanted)) * MILLISECONDS_PER_MINUTE;
  const offset = offsetMinutesAt(new Date(firstGuess));
  return new Date(wanted - offset * MILLISECONDS_PER_MINUTE).toISOString();
}
