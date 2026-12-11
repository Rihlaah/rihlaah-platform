import { REGISTER_STEP_KEY } from './guide-state';

import type { HajjRegistrationState } from '@/lib/types/hajj';

// Card #683: what guide step 1 leaves out around the registration form. Open season, not
// registered on this device: no "Gelukt, volgende stap" (the form's own button is the way on,
// except in the preview, where it cannot be sent). Closed or not yet open: no intro ("Meld u
// hieronder aan…"), only the title and the notice. Not yet open (finding 2026-12-11): step 1 can
// only be read, so no "Ik heb mij al aangemeld" and the next button just shows the next step.
// Registered, or any other step: nothing.

export interface RegisterStepInput {
  stepKey: string;
  hasRegistrationSlot: boolean;
  // Undefined when the guide is shown without the season's registration (nothing is left out).
  registrationState?: HajjRegistrationState;
  isPreview: boolean;
  registrationNumber: string | null;
}

export interface RegisterStepView {
  hidesIntro: boolean;
  hidesNext: boolean;
  isReadOnly: boolean;
}

const SHOWS_EVERYTHING: RegisterStepView = {
  hidesIntro: false,
  hidesNext: false,
  isReadOnly: false,
};

export function registerStepViewOf(input: RegisterStepInput): RegisterStepView {
  const isUnregisteredStepOne =
    input.stepKey === REGISTER_STEP_KEY && input.hasRegistrationSlot && !input.registrationNumber;
  if (!isUnregisteredStepOne || !input.registrationState) {
    return SHOWS_EVERYTHING;
  }
  const isOpen = input.registrationState === 'open';
  return {
    hidesIntro: !isOpen,
    hidesNext: isOpen && !input.isPreview,
    isReadOnly: input.registrationState === 'not_yet_open',
  };
}
