// The viewer's zone always comes from the device/browser (contract D3),
// never from a hard-coded Dutch or Saudi choice.

import { isValidTimeZone } from './zone-offset';

/** IANA zone of the runtime (browser or server); null when it cannot be determined. */
export function readDeviceTimeZone(): string | null {
  try {
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(zone) ? zone : null;
  } catch {
    return null;
  }
}
