'use client';

import { useEffect, useState } from 'react';

import { readStoredRegistrationNumber, storageKeyFor } from '@/lib/services/hajj/guide-state';

// Card #683: whether this device registered for the season (the guide keeps the registration
// number in its localStorage entry). The guide fires HAJJ_REGISTERED_EVENT right after it stored
// one, so parts outside the guide (the sticky actions) follow without a reload.

export const HAJJ_REGISTERED_EVENT = 'rihlaah:hajj-registered';

function readRegistered(storageKey: string): boolean {
  try {
    return readStoredRegistrationNumber(window.localStorage.getItem(storageKey)) !== null;
  } catch {
    return false;
  }
}

/** False on the server and on the first render (no hydration mismatch). */
export function useRegisteredOnDevice(orgSlug: string, seasonSlug: string): boolean {
  const [isRegistered, setIsRegistered] = useState(false);
  useEffect(() => {
    const storageKey = storageKeyFor(orgSlug, seasonSlug);
    const refresh = () => setIsRegistered(readRegistered(storageKey));
    refresh();
    window.addEventListener(HAJJ_REGISTERED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(HAJJ_REGISTERED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [orgSlug, seasonSlug]);
  return isRegistered;
}
