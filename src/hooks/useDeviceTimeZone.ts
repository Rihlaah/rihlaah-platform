'use client';

import { useSyncExternalStore } from 'react';

import { readDeviceTimeZone } from '@/lib/utils/time-zone/device-time-zone';

// The zone is re-read whenever the user comes back to the page: a phone or
// laptop that travelled (or had its zone changed) while the tab was open
// must not keep showing the old zone.
function subscribeToZoneChanges(onChange: () => void): () => void {
  window.addEventListener('focus', onChange);
  document.addEventListener('visibilitychange', onChange);
  return () => {
    window.removeEventListener('focus', onChange);
    document.removeEventListener('visibilitychange', onChange);
  };
}

function readServerZone(): string | null {
  return null;
}

/**
 * IANA zone of the browser. Null while rendering on the server and during
 * hydration, so server and first client render always match; the real zone
 * arrives right after mount and follows the device when it changes.
 */
export function useDeviceTimeZone(): string | null {
  return useSyncExternalStore(subscribeToZoneChanges, readDeviceTimeZone, readServerZone);
}
