'use client';

import { createContext, useContext } from 'react';

import type { DeviceRegistration } from '@/lib/services/hajj/guide-state';

// Card #683: what the registration form in guide step 1 (a slot from the page) needs from the
// guide: whether this device already registered (and with how many co-travellers, for the photo
// blocks of step 2), and how to report a new registration.

export interface GuideRegistration {
  registrationNumber: string | null;
  companionCount: number | null;
  onRegistered: (registration: DeviceRegistration) => void;
}

const GuideRegistrationContext = createContext<GuideRegistration>({
  registrationNumber: null,
  companionCount: null,
  onRegistered: () => undefined,
});

export const GuideRegistrationProvider = GuideRegistrationContext.Provider;

export function useGuideRegistration(): GuideRegistration {
  return useContext(GuideRegistrationContext);
}
