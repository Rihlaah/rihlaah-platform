'use client';

import { createContext, useContext } from 'react';

import type { HajjPhotoField } from '@/lib/hajj-photo/unsent-photos';
import type { DeviceRegistration } from '@/lib/services/hajj/guide-state';

// Card #683: what the registration form in guide step 1 (a slot from the page) needs from the
// guide: whether this device already registered (and with how many co-travellers, for the photo
// blocks of step 2), how to report a new registration, and whether the form for somebody else
// ("Nog iemand aanmelden") stands in the place of the confirmation.

export interface GuideRegistration {
  registrationNumber: string | null;
  // The numbers sent from this device before that one.
  earlierRegistrationNumbers: string[];
  companionCount: number | null;
  // The photos that could not be uploaded with the latest registration.
  missingPhotos?: HajjPhotoField[];
  isRegisteringAnother: boolean;
  setIsRegisteringAnother: (isRegisteringAnother: boolean) => void;
  onRegistered: (registration: DeviceRegistration) => void;
}

export const NO_GUIDE_REGISTRATION: GuideRegistration = {
  registrationNumber: null,
  earlierRegistrationNumbers: [],
  companionCount: null,
  isRegisteringAnother: false,
  setIsRegisteringAnother: () => undefined,
  onRegistered: () => undefined,
};

const GuideRegistrationContext = createContext<GuideRegistration>(NO_GUIDE_REGISTRATION);

export const GuideRegistrationProvider = GuideRegistrationContext.Provider;

export function useGuideRegistration(): GuideRegistration {
  return useContext(GuideRegistrationContext);
}
