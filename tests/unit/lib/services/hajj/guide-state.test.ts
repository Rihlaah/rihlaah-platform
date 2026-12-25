import { describe, expect, it } from 'vitest';

import {
  completeStep,
  createInitialProgress,
  firstOpenStepKey,
  guideReducer,
  markEarlierStepsDone,
  parseStepHash,
  parseStoredProgress,
  phaseProgressOf,
  previousStep,
  resolveStartStep,
  showsRegistrationReminder,
  stepHash,
  toggleCheck,
} from '@/lib/services/hajj/guide-state';

const STEPS = [
  { key: 'aanmelden', number: 1, phase: 1 },
  { key: 'documenten', number: 2, phase: 1 },
  { key: 'account', number: 3, phase: 2 },
  { key: 'wallet', number: 4, phase: 3 },
];

describe('guide state', () => {
  it('starts on the first step with nothing done', () => {
    expect(createInitialProgress(STEPS)).toEqual({
      current: 'aanmelden',
      done: {},
      checks: {},
      registrationNumber: null,
      earlierRegistrationNumbers: [],
      companionCount: null,
      returnStepKey: null,
    });
  });

  it('Gelukt marks the open step done and opens the next', () => {
    const next = completeStep(STEPS, createInitialProgress(STEPS));
    expect(next.current).toBe('documenten');
    expect(next.done).toEqual({ aanmelden: true });
  });

  it('Gelukt on the last step marks it done and stays there', () => {
    const last = { ...createInitialProgress(STEPS), current: 'wallet' };
    const next = completeStep(STEPS, last);
    expect(next.current).toBe('wallet');
    expect(next.done.wallet).toBe(true);
  });

  it('Vorige stops at the first step', () => {
    expect(previousStep(STEPS, createInitialProgress(STEPS)).current).toBe('aanmelden');
    const second = { ...createInitialProgress(STEPS), current: 'documenten' };
    expect(previousStep(STEPS, second).current).toBe('aanmelden');
  });

  it('Waar bent u nu? checks every earlier step and opens the chosen one', () => {
    const next = markEarlierStepsDone(STEPS, createInitialProgress(STEPS), 'account');
    expect(next.current).toBe('account');
    expect(next.done).toEqual({ documenten: true });
  });

  it('ignores an unknown step in the picker and in goto', () => {
    const start = createInitialProgress(STEPS);
    expect(markEarlierStepsDone(STEPS, start, 'nope')).toBe(start);
    expect(guideReducer(STEPS, start, { type: 'goto', stepKey: 'nope' })).toBe(start);
  });

  it('toggles a check on and off', () => {
    const on = toggleCheck(createInitialProgress(STEPS), 'aanmelden:0');
    expect(on.checks).toEqual({ 'aanmelden:0': true });
    expect(toggleCheck(on, 'aanmelden:0').checks).toEqual({});
  });

  it('round-trips the hash and accepts the short form', () => {
    expect(stepHash(STEPS[2])).toBe('#stap-3-account');
    expect(parseStepHash('#stap-3-account', STEPS)).toBe('account');
    expect(parseStepHash('#stap-3', STEPS)).toBe('account');
    expect(parseStepHash('#stap-9', STEPS)).toBeNull();
    expect(parseStepHash('#iets', STEPS)).toBeNull();
  });

  it('restores stored progress and drops unknown keys', () => {
    const raw = JSON.stringify({
      current: 'account',
      done: { aanmelden: true, weg: true, documenten: false },
      checks: { 'account:1': true, 'weg:0': true },
    });
    expect(parseStoredProgress(raw, STEPS)).toEqual({
      current: 'account',
      done: { aanmelden: true },
      checks: { 'account:1': true },
      registrationNumber: null,
      earlierRegistrationNumbers: [],
      companionCount: null,
      returnStepKey: null,
    });
  });

  it('falls back to the start on broken storage', () => {
    expect(parseStoredProgress('{nope', STEPS)).toEqual(createInitialProgress(STEPS));
    expect(parseStoredProgress(null, STEPS)).toEqual(createInitialProgress(STEPS));
    expect(parseStoredProgress('{"current":"x"}', STEPS).current).toBe('aanmelden');
  });

  it('opens the hash step first, then the stored step, then the first open step', () => {
    const stored = {
      current: 'account',
      done: { aanmelden: true },
      checks: {},
      registrationNumber: null,
      earlierRegistrationNumbers: [],
      companionCount: null,
      returnStepKey: null,
    };
    expect(
      resolveStartStep({ steps: STEPS, stored, hashStepKey: 'wallet', hasStoredProgress: true }),
    ).toBe('wallet');
    expect(
      resolveStartStep({ steps: STEPS, stored, hashStepKey: null, hasStoredProgress: true }),
    ).toBe('account');
    expect(
      resolveStartStep({ steps: STEPS, stored, hashStepKey: null, hasStoredProgress: false }),
    ).toBe('documenten');
    expect(
      firstOpenStepKey(STEPS, {
        ...stored,
        done: { aanmelden: true, documenten: true, account: true, wallet: true },
      }),
    ).toBe('wallet');
  });

  it('counts done steps per phase', () => {
    const progress = {
      current: 'account',
      done: { aanmelden: true, account: true },
      checks: {},
      registrationNumber: null,
      earlierRegistrationNumbers: [],
      companionCount: null,
      returnStepKey: null,
    };
    expect(phaseProgressOf(STEPS, progress)).toEqual([
      { phase: 1, total: 2, done: 1 },
      { phase: 2, total: 1, done: 1 },
      { phase: 3, total: 1, done: 0 },
    ]);
  });

  it('reducer restore replaces the state', () => {
    const restored = {
      current: 'wallet',
      done: {},
      checks: {},
      registrationNumber: null,
      earlierRegistrationNumbers: [],
      companionCount: null,
      returnStepKey: null,
    };
    expect(
      guideReducer(STEPS, createInitialProgress(STEPS), { type: 'restore', progress: restored }),
    ).toBe(restored);
  });

  it('a registration marks step 1 done, opens the next step and keeps the number', () => {
    const next = guideReducer(STEPS, createInitialProgress(STEPS), {
      type: 'registered',
      registrationNumber: 'HAJ-2027-0001',
      companionCount: 2,
    });
    expect(next).toMatchObject({
      current: 'documenten',
      done: { aanmelden: true },
      registrationNumber: 'HAJ-2027-0001',
      companionCount: 2,
    });
  });

  /* eslint-disable no-magic-numbers -- the stored counts are what is tested */
  it('restores only a sane number of announced co-travellers', () => {
    const stored = (companionCount: unknown) =>
      JSON.stringify({ current: 'account', done: {}, checks: {}, companionCount });
    expect(parseStoredProgress(stored(3), STEPS).companionCount).toBe(3);
    expect(parseStoredProgress(stored(0), STEPS).companionCount).toBe(0);
    expect(parseStoredProgress(stored(-1), STEPS).companionCount).toBeNull();
    expect(parseStoredProgress(stored(1.5), STEPS).companionCount).toBeNull();
    expect(parseStoredProgress(stored('2'), STEPS).companionCount).toBeNull();
    expect(parseStoredProgress(stored(undefined), STEPS).companionCount).toBeNull();
  });
  /* eslint-enable no-magic-numbers */

  it('restores only a well-formed registration number', () => {
    const stored = (registrationNumber: unknown) =>
      JSON.stringify({ current: 'account', done: {}, checks: {}, registrationNumber });
    expect(parseStoredProgress(stored('HAJ-2027-0001'), STEPS).registrationNumber).toBe(
      'HAJ-2027-0001',
    );
    expect(parseStoredProgress(stored('<img src=x>'), STEPS).registrationNumber).toBeNull();
    expect(parseStoredProgress(stored(true), STEPS).registrationNumber).toBeNull();
  });

  it('whereAmI leaves step 1 as it was, and remembers where to return to', () => {
    const next = markEarlierStepsDone(STEPS, createInitialProgress(STEPS), 'wallet');
    expect(next.done).toEqual({ documenten: true, account: true });
    expect(next.returnStepKey).toBe('wallet');
    const registered = { ...createInitialProgress(STEPS), done: { aanmelden: true } };
    expect(markEarlierStepsDone(STEPS, registered, 'account').done.aanmelden).toBe(true);
  });

  it('"Ik begin net" returns to nothing', () => {
    const away = markEarlierStepsDone(STEPS, createInitialProgress(STEPS), 'wallet');
    expect(markEarlierStepsDone(STEPS, away, 'aanmelden').returnStepKey).toBeNull();
  });

  it('shows the reminder while step 1 is not done and another step is open', () => {
    const start = createInitialProgress(STEPS);
    expect(showsRegistrationReminder(STEPS, start)).toBe(false);
    const away = { ...start, current: 'wallet' };
    expect(showsRegistrationReminder(STEPS, away)).toBe(true);
    expect(showsRegistrationReminder(STEPS, { ...away, done: { aanmelden: true } })).toBe(false);
  });

  it('the reminder link opens step 1 and remembers the step it left', () => {
    const away = { ...createInitialProgress(STEPS), current: 'account' };
    const next = guideReducer(STEPS, away, { type: 'openRegisterStep' });
    expect(next).toMatchObject({ current: 'aanmelden', returnStepKey: 'account' });
    const again = guideReducer(STEPS, next, { type: 'openRegisterStep' });
    expect(again.returnStepKey).toBe('account');
  });

  it('"Ik heb mij al aangemeld" checks step 1 and reopens the step the visitor came from', () => {
    const away = guideReducer(STEPS, createInitialProgress(STEPS), {
      type: 'whereAmI',
      stepKey: 'wallet',
    });
    const atStepOne = guideReducer(STEPS, away, { type: 'goto', stepKey: 'aanmelden' });
    const next = guideReducer(STEPS, atStepOne, { type: 'alreadyRegistered' });
    expect(next).toMatchObject({ current: 'wallet', returnStepKey: null });
    expect(next.done.aanmelden).toBe(true);
    expect(next.registrationNumber).toBeNull();
  });

  it('"Ik heb mij al aangemeld" without a step to return to opens the step after step 1', () => {
    const next = guideReducer(STEPS, createInitialProgress(STEPS), { type: 'alreadyRegistered' });
    expect(next).toMatchObject({ current: 'documenten', done: { aanmelden: true } });
  });

  it('parses progress stored before returnStepKey existed', () => {
    const old = JSON.stringify({ current: 'account', done: { aanmelden: true }, checks: {} });
    expect(parseStoredProgress(old, STEPS).returnStepKey).toBeNull();
    const stored = JSON.stringify({
      current: 'account',
      done: {},
      checks: {},
      returnStepKey: 'wallet',
    });
    expect(parseStoredProgress(stored, STEPS).returnStepKey).toBe('wallet');
    const unknown = JSON.stringify({
      current: 'account',
      done: {},
      checks: {},
      returnStepKey: 'x',
    });
    expect(parseStoredProgress(unknown, STEPS).returnStepKey).toBeNull();
  });

  it('accepts the old and the new registration number format', () => {
    const stored = (registrationNumber: string) =>
      JSON.stringify({ current: 'account', done: {}, checks: {}, registrationNumber });
    expect(parseStoredProgress(stored('HAJ-2027-05-0001'), STEPS).registrationNumber).toBe(
      'HAJ-2027-05-0001',
    );
    expect(parseStoredProgress(stored('HAJ-2027-5-0001'), STEPS).registrationNumber).toBeNull();
  });

  it('accepts HAJJ-<year>-<5 digits> (finding 2026-12-11)', () => {
    const stored = (registrationNumber: string) =>
      JSON.stringify({ current: 'account', done: {}, checks: {}, registrationNumber });
    expect(parseStoredProgress(stored('HAJJ-2027-00635'), STEPS).registrationNumber).toBe(
      'HAJJ-2027-00635',
    );
    expect(parseStoredProgress(stored('HAJJ-2027-05-00635'), STEPS).registrationNumber).toBeNull();
    expect(parseStoredProgress(stored('HAJJ-2027-635'), STEPS).registrationNumber).toBeNull();
  });

  describe('a second registration from this device', () => {
    const FIRST = 'HAJJ-2027-00001';
    const SECOND = 'HAJJ-2027-00002';
    const register = (
      progress: ReturnType<typeof createInitialProgress>,
      registrationNumber: string,
      companionCount: number,
    ) => guideReducer(STEPS, progress, { type: 'registered', registrationNumber, companionCount });

    it('shows the new number and keeps the first as an earlier one', () => {
      const once = register(createInitialProgress(STEPS), FIRST, 0);
      expect(once.earlierRegistrationNumbers).toEqual([]);
      const twice = register(once, SECOND, 0);
      expect(twice).toMatchObject({
        registrationNumber: SECOND,
        earlierRegistrationNumbers: [FIRST],
      });
    });

    it('leaves the open step, the checks and the way back as they were', () => {
      const once = register(createInitialProgress(STEPS), FIRST, 0);
      const further = { ...once, current: 'wallet', checks: { 'account:1': true } };
      const twice = register(further, SECOND, 0);
      expect(twice).toMatchObject({
        current: 'wallet',
        checks: { 'account:1': true },
        done: once.done,
      });
    });

    it('counts everyone registered from this device next to the first person', () => {
      const once = register(createInitialProgress(STEPS), FIRST, 2);
      // Two co-travellers, the second main person and the one who travels with them.
      expect(register(once, SECOND, 1).companionCount).toBe(4);
      // Stored before the count existed.
      expect(register({ ...once, companionCount: null }, SECOND, 0).companionCount).toBe(1);
    });

    it('survives a reload', () => {
      const twice = register(register(createInitialProgress(STEPS), FIRST, 0), SECOND, 0);
      expect(parseStoredProgress(JSON.stringify(twice), STEPS)).toEqual(twice);
    });

    it('reads progress stored with one number, and drops what is no registration number', () => {
      const stored = (earlierRegistrationNumbers: unknown) =>
        parseStoredProgress(
          JSON.stringify({ registrationNumber: SECOND, earlierRegistrationNumbers }),
          STEPS,
        ).earlierRegistrationNumbers;
      expect(stored(undefined)).toEqual([]);
      expect(stored('HAJJ-2027-00001')).toEqual([]);
      expect(stored([FIRST, '<img src=x>', 7, FIRST, SECOND])).toEqual([FIRST]);
    });
  });
});
