import { describe, expect, it } from 'vitest';

import { personTypeTexts } from '@/lib/booking-settings/person-type-display';
import { translatorFor } from '@/lib/i18n/server/translator';
import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #703: the shipped default person types are generated Dutch text. They
// stay stored as they are and are translated only when shown, and only when a
// field still equals the shipped text of its own category exactly.

type Texts = [name: string, description: string, singular: string];

const TRANSLATED: Record<'en' | 'ar', Record<'adult' | 'child' | 'infant', Texts>> = {
  en: {
    adult: ['Adults', 'From 12 years', 'Adult'],
    child: ['Children', '2 to 11 years', 'Child'],
    infant: ['Babies', '0 to 1 year', 'Baby'],
  },
  ar: {
    adult: ['البالغون', 'من 12 سنة فما فوق', 'بالغ'],
    child: ['الأطفال', 'من 2 إلى 11 سنة', 'طفل'],
    infant: ['الرضع', 'من 0 إلى 1 سنة', 'رضيع'],
  },
};

async function textsOf(person: Partial<PersonTypeConfig>, locale: EnabledLocale) {
  const translate = await translatorFor(locale, 'public.booking.personTypes');
  return personTypeTexts({ name: '', ...person }, translate);
}

function shippedDefault(category: 'adult' | 'child' | 'infant'): PersonTypeConfig {
  return DEFAULT_PERSON_TYPES.find((person) => person.category === category) as PersonTypeConfig;
}

describe('personTypeTexts for the shipped defaults', () => {
  it.each(['en', 'ar'] as const)('translates every default field in %s', async (locale) => {
    for (const category of ['adult', 'child', 'infant'] as const) {
      const texts = await textsOf(shippedDefault(category), locale);

      expect([texts.name, texts.description, texts.singular]).toEqual(TRANSLATED[locale][category]);
    }
  });

  it('shows the stored Dutch text unchanged in Dutch', async () => {
    for (const person of DEFAULT_PERSON_TYPES) {
      const texts = await textsOf(person, 'nl');

      expect(texts).toEqual({
        name: person.name,
        description: person.description,
        singular: person.label_singular,
      });
    }
  });
});

describe('personTypeTexts for text the organisation typed', () => {
  it('keeps a typed name and translates the default description and singular', async () => {
    const texts = await textsOf({ ...shippedDefault('adult'), name: 'Pelgrims' }, 'en');

    expect(texts).toEqual({ name: 'Pelgrims', description: 'From 12 years', singular: 'Adult' });
  });

  it('keeps a typed description and translates the default name and singular', async () => {
    const typed = { ...shippedDefault('child'), description: 'Tot en met 11 jaar' };
    const texts = await textsOf(typed, 'ar');

    expect(texts).toEqual({ name: 'الأطفال', description: 'Tot en met 11 jaar', singular: 'طفل' });
  });

  it('keeps a typed singular label', async () => {
    const texts = await textsOf({ ...shippedDefault('infant'), label_singular: 'Peuter' }, 'en');

    expect(texts.singular).toBe('Peuter');
    expect(texts.name).toBe('Babies');
  });

  it('keeps a default text that sits under another category', async () => {
    const mismatched = { ...shippedDefault('adult'), category: 'child' as const };
    const texts = await textsOf(mismatched, 'en');

    expect(texts).toEqual({
      name: 'Volwassenen',
      description: 'Vanaf 12 jaar',
      singular: 'Volwassene',
    });
  });

  it('keeps text that is only nearly the shipped default', async () => {
    const nearly = {
      ...shippedDefault('adult'),
      name: 'volwassenen',
      description: 'Vanaf 12 jaar ',
    };
    const texts = await textsOf(nearly, 'en');

    expect(texts.name).toBe('volwassenen');
    expect(texts.description).toBe('Vanaf 12 jaar ');
  });

  it('keeps every text of a person type without a category', async () => {
    const texts = await textsOf({ ...shippedDefault('adult'), category: undefined }, 'ar');

    expect(texts.name).toBe('Volwassenen');
    expect(texts.description).toBe('Vanaf 12 jaar');
  });
});

describe('personTypeTexts for missing fields', () => {
  it('leaves a missing description missing', async () => {
    const texts = await textsOf({ name: 'Volwassen', category: 'adult' }, 'en');

    expect(texts.description).toBeUndefined();
  });

  it('falls back to the shown name when there is no singular label', async () => {
    const withoutSingular = { ...shippedDefault('child'), label_singular: undefined };

    expect((await textsOf(withoutSingular, 'en')).singular).toBe('Children');
    expect((await textsOf({ name: 'Peuters', category: 'child' }, 'en')).singular).toBe('Peuters');
  });
});
