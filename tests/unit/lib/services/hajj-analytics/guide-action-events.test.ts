import { describe, expect, it } from 'vitest';

import { guideActionEventOf } from '@/lib/services/hajj-analytics/guide-action-events';

import type { GuideProgress } from '@/lib/services/hajj/guide-state';

// Card #687: which guide actions are analytics events.

const PROGRESS: GuideProgress = {
  current: 'paspoort-en-pasfoto',
  done: {},
  checks: {},
  registrationNumber: null,
  earlierRegistrationNumbers: [],
  companionCount: null,
  returnStepKey: null,
};

describe('guideActionEventOf', () => {
  it('records the step that was completed, not the one that opens', () => {
    expect(guideActionEventOf({ type: 'complete' }, PROGRESS)).toEqual({
      type: 'step_complete',
      stepKey: 'paspoort-en-pasfoto',
    });
  });

  it('records the step chosen in "Waar sta je in je voorbereiding?"', () => {
    expect(guideActionEventOf({ type: 'whereAmI', stepKey: 'e-wallet' }, PROGRESS)).toEqual({
      type: 'where_am_i',
      stepKey: 'e-wallet',
    });
  });

  it('records "already registered" and a finished registration', () => {
    expect(guideActionEventOf({ type: 'alreadyRegistered' }, PROGRESS)).toEqual({
      type: 'already_registered',
    });
    const registered = {
      type: 'registered',
      registrationNumber: 'HAJ-2027-0001',
      companionCount: 1,
    } as const;
    expect(guideActionEventOf(registered, PROGRESS)).toEqual({ type: 'registration_sent' });
  });

  it.each([
    { type: 'goto', stepKey: 'e-wallet' },
    { type: 'previous' },
    { type: 'openRegisterStep' },
    { type: 'toggleCheck', checkKey: 'a:0' },
    { type: 'restore', progress: PROGRESS },
  ] as const)('records nothing for %j', (action) => {
    expect(guideActionEventOf(action, PROGRESS)).toBeNull();
  });
});
