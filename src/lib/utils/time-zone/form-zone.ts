// Which zone a trip-time form pre-selects (contract 2.4):
//   new item                   -> the device zone;
//   existing item with a zone  -> its stored zone;
//   existing item without one  -> the zone of the stay on that date, else the device zone.
// A device zone the server would refuse falls back to Europe/Amsterdam.

import { isStorableTimeZone, storableTimeZoneOrDefault } from './storable-time-zone';

import type { StayZone } from './stay-zone';

export interface DefaultFormZoneInput {
  storedZone: string | null | undefined;
  isNewItem: boolean;
  stay: StayZone | null;
  deviceZone: string | null;
}

export function resolveDefaultFormZone(input: DefaultFormZoneInput): string {
  if (input.isNewItem) {
    return storableTimeZoneOrDefault(input.deviceZone);
  }
  if (isStorableTimeZone(input.storedZone)) {
    return input.storedZone;
  }
  return input.stay?.zone ?? storableTimeZoneOrDefault(input.deviceZone);
}
