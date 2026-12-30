import { describe, expect, it } from 'vitest';

import {
  completenessOf,
  diffFields,
  mergeFields,
  potentialNameOf,
} from '@/lib/services/hajj-potentials/potential-fields';
import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';

// Card #860: "fields" of a potential = what the customer typed, then the organiser's corrections.

const RULES = { features: NO_HAJJ_FEATURES, customQuestions: [] };

describe('mergeFields', () => {
  it('lets a correction win, also an empty one', () => {
    const merged = mergeFields(
      { first_name: 'anas', last_name: 'B', email: 'a@b.nl' },
      { first_name: 'Anass', email: '' },
    );

    expect(merged).toEqual({ first_name: 'Anass', last_name: 'B', email: '' });
  });
});

describe('potentialNameOf', () => {
  it('takes the traveller, else the contact person, else nothing', () => {
    expect(potentialNameOf({ first_name: 'anass' })).toBe('anass');
    expect(potentialNameOf({ contact_first_name: 'Aisha', contact_last_name: 'J' })).toBe(
      'Aisha J',
    );
    expect(potentialNameOf({ email: 'a@b.nl' })).toBe('');
  });
});

describe('completenessOf', () => {
  it('counts the needed fields that are filled in', () => {
    expect(completenessOf({ first_name: 'anass', last_name: ' ', email: '' }, RULES)).toEqual({
      filled: 1,
      needed: 6,
    });
  });

  it('also needs the contact person when registering for someone else', () => {
    const rules = { ...RULES, features: { ...NO_HAJJ_FEATURES, other: true } };

    const sixAlwaysAndThreeOfTheContact = 6 + 3;

    expect(completenessOf({ registered_for: 'other' }, rules).needed).toBe(
      sixAlwaysAndThreeOfTheContact,
    );
  });

  it('needs the required questions of the organiser', () => {
    const rules = {
      ...RULES,
      customQuestions: [
        { id: 'q1', label: 'Diet', kind: 'text' as const, required: true },
        { id: 'q2', label: 'Bus', kind: 'yes_no' as const, required: false },
      ],
    };

    expect(completenessOf({ custom_answers: { q1: 'no' } }, rules)).toEqual({
      filled: 1,
      needed: 7,
    });
  });
});

describe('diffFields', () => {
  it('keeps only what differs from the shown values', () => {
    const shown = { first_name: 'anass', call_me: true, custom_answers: { q1: 'a' } };

    expect(
      diffFields(shown, { first_name: 'anass', call_me: false, custom_answers: { q1: 'a' } }),
    ).toEqual({ call_me: false });
  });

  it('counts an emptied field as a change and an absent empty one as none', () => {
    expect(diffFields({ email: 'x' }, { email: '', phone: '' })).toEqual({ email: '' });
  });
});
