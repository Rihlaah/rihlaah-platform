'use client';

import { createContext, useContext } from 'react';

// Card #683: what the registration form in guide step 1 (a slot from the page) needs from the
// guide: whether this device already registered, and how to report a new registration.

export interface GuideRegistration {
  registrationNumber: string | null;
  onRegistered: (registrationNumber: string) => void;
}

const GuideRegistrationContext = createContext<GuideRegistration>({
  registrationNumber: null,
  onRegistered: () => undefined,
});

export const GuideRegistrationProvider = GuideRegistrationContext.Provider;

export function useGuideRegistration(): GuideRegistration {
  return useContext(GuideRegistrationContext);
}
