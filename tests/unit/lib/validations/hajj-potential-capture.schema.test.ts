import { describe, expect, it } from 'vitest';

import {
  hajjPotentialFieldsSchema,
  hajjPotentialRequestSchema,
  potentialTokenOf,
} from '@/lib/validations/hajj-potential-capture.schema';

// Card #860: half-typed answers are fine, and one bad field never loses the others.

const TOKEN_BYTES = 24;
const NAME_LIMIT = 100;
const MAX_ANSWERS = 10;
const TOKEN = 'a1'.repeat(TOKEN_BYTES);
const fieldsOf = (fields: Record<string, unknown>) => hajjPotentialFieldsSchema.parse(fields);

describe('hajjPotentialFieldsSchema', () => {
  it('takes a half-typed form as it is', () => {
    const typed = { first_name: 'An', email: 'anass@', phone: '06', passport_expiry_date: '20' };
    expect(fieldsOf(typed)).toEqual(typed);
  });

  it('takes every field of the registration', () => {
    const all = {
      first_name: 'Anass',
      last_name: 'Test',
      gender: 'male',
      email: 'a@example.test',
      phone: '0612345678',
      passport_number: 'NX0011234',
      companion_count: 2,
      consent: true,
      registered_for: 'other',
      contact_relation: 'Broer',
      contact_first_name: 'Ali',
      contact_last_name: 'Test',
      nusuk_status: 'busy',
      wheelchair: 'far',
      nationality: 'NL',
      passport_expiry_date: '2030-01-01',
      call_me: true,
      news_mail: false,
      news_wa: true,
      custom_answers: { diet: 'geen', first_time: false },
    };
    expect(fieldsOf(all)).toEqual(all);
  });

  it('cuts a long text without cutting an emoji in half', () => {
    const { first_name: name } = fieldsOf({ first_name: '😀'.repeat(NAME_LIMIT + 1) });
    expect(name).toBe('😀'.repeat(NAME_LIMIT));
  });

  it('drops blanks, wrong types and unknown names, and keeps the rest', () => {
    expect(
      fieldsOf({
        first_name: 'Anass',
        last_name: 42,
        email: '  ',
        gender: 'x',
        companion_count: 1.5,
        consent: 'yes',
        custom_answers: 'none',
        status: 'handled',
      }),
    ).toEqual({ first_name: 'Anass' });
  });

  it('removes what a jsonb column refuses', () => {
    expect(fieldsOf({ first_name: 'An\u0000as\ud83ds' })).toEqual({ first_name: 'Anass' });
  });

  it('keeps at most ten usable own answers', () => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`q_${i}`, 'x']));
    const { custom_answers: answers } = fieldsOf({
      custom_answers: { 'Not an id': 'x', nested: { deep: 1 }, blank: ' ', ...many },
    });
    expect(Object.keys(answers!)).toHaveLength(MAX_ANSWERS);
    expect(answers).not.toHaveProperty('nested');
  });
});

describe('hajjPotentialRequestSchema', () => {
  it('ignores a draft it cannot read', () => {
    const parsed = hajjPotentialRequestSchema.parse({
      token: TOKEN,
      revision: 1,
      fields: { first_name: 'A' },
      draft_id: 'nope',
      draft_token: null,
      photo_path: 7,
    });
    expect(parsed).toEqual({ token: TOKEN, revision: 1, fields: { first_name: 'A' } });
  });

  it.each([
    ['no token', { revision: 1, fields: {} }],
    ['a bad token', { token: 'x', revision: 1, fields: {} }],
    ['no revision', { token: TOKEN, fields: {} }],
    ['no fields', { token: TOKEN, revision: 1 }],
    ['no object', null],
  ])('refuses %s', (_label, body) => {
    expect(hajjPotentialRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('potentialTokenOf', () => {
  it('reads a token and nothing else', () => {
    expect(potentialTokenOf({ potential_token: TOKEN })).toBe(TOKEN);
    for (const body of [null, 'x', {}, { potential_token: 'x' }, { potential_token: 1 }]) {
      expect(potentialTokenOf(body)).toBeNull();
    }
  });
});
