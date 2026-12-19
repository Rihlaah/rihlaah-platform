import { describe, expect, it } from 'vitest';

import { toCreateRegistrationPayload } from '@/lib/services/hajj-registration/registration-submit-service';
import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import {
  DUTCH_VALIDATION,
  hajjRegistrationSchema,
} from '@/lib/validations/hajj-registration-dutch';
import { parseHajjRegistration } from '@/lib/validations/hajj-registration-rules';

import { hajjShortPayload } from '../../../stubs/hajj-registration-payload';

// Card #763: answers of the optional season features. Refused when the feature is off; registering
// for someone else needs the contact person and moves the contact data off the traveller.

const RULES = {
  maxPersons: 10,
  passportCopyRequirement: 'optional',
  photoRequirement: 'optional',
} as const;
const NOW = new Date('2026-12-19T12:00:00Z');

function parse(extra: Record<string, unknown>, features = NO_HAJJ_FEATURES) {
  return parseHajjRegistration(hajjShortPayload(extra), { ...RULES, features }, DUTCH_VALIDATION);
}

describe('answers of features that are off', () => {
  it('a registration without extras is accepted as before', () => {
    expect(parse({}).success).toBe(true);
  });

  it('refuses every answer when its feature is off', () => {
    for (const extra of [
      { registered_for: 'other' },
      { nusuk_status: 'no' },
      { wheelchair: 'far' },
      { call_me: true },
      { news_mail: true },
      { nationality: 'NL' },
    ]) {
      expect(parse(extra).success, JSON.stringify(extra)).toBe(false);
    }
  });
});

describe('answers of features that are on', () => {
  const on = { ...NO_HAJJ_FEATURES, other: true, updates: true, questions: ['nusuk' as const] };

  it('accepts the asked question and the price-update ticks', () => {
    expect(parse({ nusuk_status: 'busy', news_mail: true }, on).success).toBe(true);
  });

  it('still refuses a question that is not asked', () => {
    expect(parse({ wheelchair: 'far' }, on).success).toBe(false);
  });

  it('needs the contact person when registering for someone else', () => {
    const result = parse({ registered_for: 'other' }, on);
    expect(result.success).toBe(false);
    expect(parse({ registered_for: 'self' }, on).success).toBe(true);
  });
});

describe('payload for someone else', () => {
  it('puts the contact person in the contact and keeps their details off the traveller', () => {
    const input = hajjRegistrationSchema.parse(
      hajjShortPayload({
        registered_for: 'other',
        contact_relation: 'Zoon',
        contact_first_name: 'Karim',
        contact_last_name: 'Jansen',
        news_mail: true,
      }),
    );
    const payload = toCreateRegistrationPayload(input, NOW) as {
      contact: Record<string, unknown>;
      persons: Array<Record<string, unknown>>;
      extras: Record<string, unknown>;
    };
    expect(payload.contact).toMatchObject({ first_name: 'Karim', last_name: 'Jansen' });
    expect(payload.persons[0]).toMatchObject({ email: null, phone: null });
    expect(payload.extras).toEqual({
      registered_for: 'other',
      contact_relation: 'Zoon',
      news_mail: true,
    });
  });

  it('sends no extras for a plain registration', () => {
    const payload = toCreateRegistrationPayload(
      hajjRegistrationSchema.parse(hajjShortPayload()),
      NOW,
    );
    expect(payload).not.toHaveProperty('extras');
  });
});
