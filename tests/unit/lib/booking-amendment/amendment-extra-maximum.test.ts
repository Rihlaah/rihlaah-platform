import { describe, expect, it } from 'vitest';

import { errorText } from '@/lib/booking-amendment/amendment-copy';
import { extraMaxPerPerson } from '@/lib/booking-amendment/amendment-wizard-persons';

import type { WizardContext } from '@/lib/booking-amendment/amendment-wizard-persons';
import type { WizardState } from '@/lib/booking-amendment/amendment-wizard-state';

const offer = { extras: [{ code: 'DINER', max_per_person: 1 }] };

function contextWith(held: object[]): WizardContext {
  return { version: 1, base: { ...offer, extras_held: held }, target: offer } as never;
}

const sameTrip = { tripId: null } as WizardState;

describe('wizard maximum per person (card #795)', () => {
  it('keeps what the booking recorded for an extra it holds', () => {
    const legacy = contextWith([{ extra_code: 'DINER' }]);
    expect(extraMaxPerPerson(sameTrip, legacy, 'DINER')).toBeUndefined();
  });

  it('takes the trip maximum for a new extra or a new trip', () => {
    expect(extraMaxPerPerson(sameTrip, contextWith([]), 'DINER')).toBe(1);
    const moved = { tripId: 'trip-2' } as WizardState;
    expect(extraMaxPerPerson(moved, contextWith([{ extra_code: 'DINER' }]), 'DINER')).toBe(1);
  });

  it('explains both refusals in Dutch', () => {
    expect(errorText({ code: 'EXTRA_MAX_PER_PERSON', extras: ['Diner'] })).toContain('1 per');
    expect(errorText({ code: 'EXTRA_QUANTITY_EXCEEDED', extras: ['Diner'] })).toContain('Diner');
  });
});
