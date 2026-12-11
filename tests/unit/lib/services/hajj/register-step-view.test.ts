import { describe, expect, it } from 'vitest';

import { type RegisterStepInput, registerStepViewOf } from '@/lib/services/hajj/register-step-view';

// Card #683: what guide step 1 leaves out around the registration form, per registration state.

function viewOf(overrides: Partial<RegisterStepInput> = {}) {
  return registerStepViewOf({
    stepKey: 'aanmelden',
    hasRegistrationSlot: true,
    registrationState: 'open',
    isPreview: false,
    registrationNumber: null,
    ...overrides,
  });
}

describe('registerStepViewOf', () => {
  it('open season: keeps the intro and hides the next button', () => {
    expect(viewOf()).toEqual({ hidesIntro: false, hidesNext: true, isReadOnly: false });
  });

  it('closed season: hides the intro and keeps the next button', () => {
    expect(viewOf({ registrationState: 'closed' })).toEqual({
      hidesIntro: true,
      hidesNext: false,
      isReadOnly: false,
    });
  });

  it('not yet open: hides the intro, keeps the next button, step 1 is read-only', () => {
    expect(viewOf({ registrationState: 'not_yet_open' })).toEqual({
      hidesIntro: true,
      hidesNext: false,
      isReadOnly: true,
    });
    expect(viewOf({ registrationState: 'not_yet_open', isPreview: true }).isReadOnly).toBe(true);
  });

  it.each(['open', 'closed', 'not_yet_open'] as const)(
    'registered on this device (%s): shows everything',
    (registrationState) => {
      expect(viewOf({ registrationState, registrationNumber: 'HAJ-2027-0001' })).toEqual({
        hidesIntro: false,
        hidesNext: false,
        isReadOnly: false,
      });
    },
  );

  it('preview of an open season keeps the next button (the form cannot be sent)', () => {
    expect(viewOf({ isPreview: true })).toEqual({
      hidesIntro: false,
      hidesNext: false,
      isReadOnly: false,
    });
  });

  it('leaves other steps and a guide without the registration alone', () => {
    const everything = { hidesIntro: false, hidesNext: false, isReadOnly: false };
    expect(viewOf({ stepKey: 'documenten-klaarzetten', registrationState: 'closed' })).toEqual(
      everything,
    );
    expect(viewOf({ hasRegistrationSlot: false })).toEqual(everything);
    expect(viewOf({ registrationState: undefined })).toEqual(everything);
  });
});
