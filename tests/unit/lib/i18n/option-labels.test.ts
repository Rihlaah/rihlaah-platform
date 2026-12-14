import { createTranslator } from 'next-intl';

import { describe, expect, it } from 'vitest';

import { intlTagOf } from '@/lib/i18n/locale-registry';
import { loadMessages } from '@/lib/i18n/messages/load-messages';
import {
  GENDER_OPTIONS,
  optionLabel,
  type OptionList,
  PREFERRED_LANGUAGE_OPTIONS,
  RELATIONSHIP_OPTIONS,
} from '@/lib/i18n/option-labels';

// Card #703: the stored Dutch value never changes; its label follows the language.

const LISTS: Record<string, OptionList> = {
  preferredLanguage: PREFERRED_LANGUAGE_OPTIONS,
  relationship: RELATIONSHIP_OPTIONS,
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
