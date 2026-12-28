import { createTranslator } from 'next-intl';

import { describe, expect, it } from 'vitest';

import { intlTagOf } from '@/lib/i18n/locale-registry';
import { loadMessages } from '@/lib/i18n/messages/load-messages';
import {
  CONTACT_METHOD_OPTIONS,
  EMERGENCY_RELATION_OPTIONS,
  GENDER_OPTIONS,
  MEDICAL_CONDITION_OPTIONS,
  NATIONALITY_OPTIONS,
  optionLabel,
  type OptionList,
  optionSlugOf,
  PREFERRED_LANGUAGE_OPTIONS,
  RELATIONSHIP_OPTIONS,
} from '@/lib/i18n/option-labels';

// Card #703: the stored Dutch value never changes; its label follows the language.

const LISTS: Record<string, OptionList> = {
  preferredLanguage: PREFERRED_LANGUAGE_OPTIONS,
  relationship: RELATIONSHIP_OPTIONS,
  nationality: NATIONALITY_OPTIONS,
  medicalCondition: MEDICAL_CONDITION_OPTIONS,
  emergencyRelation: EMERGENCY_RELATION_OPTIONS,
  contactMethod: CONTACT_METHOD_OPTIONS,
};

async function optionsTranslator(locale: 'nl' | 'en' | 'ar') {
  const messages = await loadMessages(locale);
  const translator = createTranslator({
    locale: intlTagOf(locale),
    messages,
    namespace: 'options',
  });
  return (key: string) => translator(key as never);
}

describe('optionLabel', () => {
  it.each(Object.entries(LISTS))(
    'labels every %s value in all three languages',
    async (_name, list) => {
      const [nl, en, ar] = await Promise.all([
        optionsTranslator('nl'),
        optionsTranslator('en'),
        optionsTranslator('ar'),
      ]);
      for (const stored of Object.keys(list.slugs)) {
        expect(optionLabel(list, stored, nl)).toBe(stored);
        expect(optionLabel(list, stored, en)).not.toMatch(/^options\./);
        expect(optionLabel(list, stored, ar)).not.toMatch(/^options\./);
        expect(optionLabel(list, stored, en)).not.toBe('');
      }
    },
  );

  it('shows the Dutch gender words for the stored codes', async () => {
    const nl = await optionsTranslator('nl');
    expect(optionLabel(GENDER_OPTIONS, 'male', nl)).toBe('Man');
    expect(optionLabel(GENDER_OPTIONS, 'female', nl)).toBe('Vrouw');
  });

  it('returns an unknown value as stored', async () => {
    const en = await optionsTranslator('en');
    expect(optionLabel(RELATIONSHIP_OPTIONS, 'Oom', en)).toBe('Oom');
    expect(optionLabel(RELATIONSHIP_OPTIONS, 'toString', en)).toBe('toString');
  });
});

describe('option slugs', () => {
  it('builds stable camelCase slugs', () => {
    expect(optionSlugOf('Dominicaanse (Republiek)')).toBe('dominicaanseRepubliek');
    expect(optionSlugOf('Sao Tomé en Principe')).toBe('saoTomeEnPrincipe');
    expect(optionSlugOf('ADHD / ADD')).toBe('adhdAdd');
  });

  it('gives every stored value its own slug', () => {
    for (const list of [NATIONALITY_OPTIONS, MEDICAL_CONDITION_OPTIONS]) {
      const slugs = Object.values(list.slugs);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });

  it('keeps Dutch stored values word for word and translates the others', async () => {
    const [nl, en, ar] = await Promise.all([
      optionsTranslator('nl'),
      optionsTranslator('en'),
      optionsTranslator('ar'),
    ]);
    expect(optionLabel(NATIONALITY_OPTIONS, 'Marokkaanse', nl)).toBe('Marokkaanse');
    expect(optionLabel(NATIONALITY_OPTIONS, 'Marokkaanse', en)).toBe('Moroccan');
    expect(optionLabel(NATIONALITY_OPTIONS, 'Marokkaanse', ar)).toBe('مغربية');
    expect(optionLabel(MEDICAL_CONDITION_OPTIONS, 'Epilepsie', en)).toBe('Epilepsy');
  });
});
