// Zones the server accepts in a time zone column: IANA Area/Location names
// and UTC. Offsets, abbreviations and Etc/GMT+N zones are refused with
// INVALID_TIME_ZONE, so they must never be sent (browsers in containers or
// on odd devices can report them as their zone).

import { DEFAULT_ORGANIZATION_TIME_ZONE } from '../date-time';
import { isValidTimeZone } from './zone-offset';

export const DEFAULT_STORED_TIME_ZONE = DEFAULT_ORGANIZATION_TIME_ZONE;

const REFUSED_PREFIXES = ['Etc/', 'posix/', 'right/', 'SystemV/'];
const ALLOWED_ETC_ZONE = 'Etc/UTC';

/** True when the server would accept this zone name in a time zone column. */
export function isStorableTimeZone(value: string | null | undefined): value is string {
  if (!isValidTimeZone(value)) {
    return false;
  }
  const isRefusedPrefix = REFUSED_PREFIXES.some((prefix) => value.startsWith(prefix));
  return !isRefusedPrefix || value === ALLOWED_ETC_ZONE;
}

/** The zone itself when it is storable, else Europe/Amsterdam. */
export function storableTimeZoneOrDefault(value: string | null | undefined): string {
  return isStorableTimeZone(value) ? value : DEFAULT_STORED_TIME_ZONE;
}
