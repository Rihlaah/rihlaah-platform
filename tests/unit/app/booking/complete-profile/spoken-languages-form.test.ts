import { describe, expect, it } from 'vitest';

import type { PilgrimFormData } from '@/app/booking/complete-profile/CompleteProfilePilgrimCard';

import {
  applySpokenLanguageRefusal,
  initialSpokenLanguages,
  markMissingSpokenLanguages,
  pilgrimsMissingSpokenLanguages,
  spokenLanguagesPayload,
} from '@/app/booking/complete-profile/spoken-languages-form';

const ADULT = { person_type_category: 'adult' };
const BABY = { person_type_category: 'infant' };
const person = (spokenLanguages?: string[]) => ({ spokenLanguages }) as PilgrimFormData;

describe('spoken languages of the complete-profile form (card #735)', () => {
  it('restores the saved draft list and treats NULL as not asked', () => {
    expect(initialSpokenLanguages({ spoken_languages: ['ar', 'nl'] })).toEqual(['ar', 'nl']);
    expect(initialSpokenLanguages({ spoken_languages: null })).toEqual([]);
    expect(initialSpokenLanguages({})).toEqual([]);
  });

  it('puts the list in the payload under spoken_languages', () => {
    expect(spokenLanguagesPayload(ADULT, person(['tr']))).toEqual({ spoken_languages: ['tr'] });
    expect(spokenLanguagesPayload(ADULT, person(undefined))).toEqual({ spoken_languages: [] });
  });

  it('finds the persons without a language', () => {
    const data = { a: person(['nl']), b: person([]), c: person(undefined) };
    const pilgrims = Object.keys(data).map((id) => ({ id, ...ADULT }));
    expect(pilgrimsMissingSpokenLanguages(pilgrims, data)).toEqual(['b', 'c']);
  });

  it('asks nothing of a baby and sends no language for one (#752)', () => {
    const pilgrims = [{ id: 'a', ...BABY }, { id: 'b' }];
    expect(pilgrimsMissingSpokenLanguages(pilgrims, { a: person([]), b: person([]) })).toEqual([
      'b',
    ]);
    expect(spokenLanguagesPayload(BABY, person(['nl']))).toEqual({ spoken_languages: [] });
  });

  it('marks the missing persons with the message it is given', () => {
    const next = markMissingSpokenLanguages(
      { a: person(['nl']), b: person([]) },
      ['b'],
      'Kies minstens één taal.',
    );
    expect(next.b.spokenLanguagesError).toBe('Kies minstens één taal.');
    expect(next.a.spokenLanguagesError).toBeUndefined();
  });

  it('maps a REQUIRED refusal to the named person', () => {
    const result = applySpokenLanguageRefusal(
      { a: person(['nl']), b: person(['nl']) },
      { code: 'SPOKEN_LANGUAGE_REQUIRED', error: 'Kies', booking_pilgrim_ids: ['b'] },
      'fallback',
    );
    expect(result?.pilgrimIds).toEqual(['b']);
    expect(result?.formData.b.spokenLanguagesError).toBe('Kies');
    expect(result?.formData.a.spokenLanguagesError).toBeUndefined();
  });

  it('maps NOT_OFFERED to every person who chose that language', () => {
    const result = applySpokenLanguageRefusal(
      { a: person(['nl']), b: person(['ku', 'nl']) },
      { code: 'SPOKEN_LANGUAGE_NOT_OFFERED', error: 'Niet aangeboden', language: 'ku' },
      'fallback',
    );
    expect(result?.pilgrimIds).toEqual(['b']);
  });

  it('uses the fallback message when the server sent no text', () => {
    const result = applySpokenLanguageRefusal(
      { a: person([]) },
      { code: 'SPOKEN_LANGUAGE_REQUIRED' },
      'fallback',
    );
    expect(result?.formData.a.spokenLanguagesError).toBe('fallback');
  });

  it('ignores other refusals', () => {
    expect(
      applySpokenLanguageRefusal({ a: person([]) }, { code: 'PASSPORT_PHOTO_MISSING' }, 'fallback'),
    ).toBeNull();
  });
});
