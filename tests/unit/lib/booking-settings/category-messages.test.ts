import { describe, expect, it } from 'vitest';

import {
  EXTRA_CATEGORY_REQUIRED_MESSAGE,
  extraCategoryLabel,
  IATA_DEVIATION_WARNING,
  personTypeCategoryLabel,
} from '@/lib/booking-settings/booking-categories';
import { translateBookingSettingsMessage } from '@/lib/booking-settings/category-messages';
import { validatePersonType } from '@/lib/types/person-type';

// Card #703: the Dutch constants are read from the nl catalog and a screen
// shows them in the language of its translators.

const translators = {
  categories: (key: string) => `[categories.${key}]`,
  backend: (key: string) => `[backend.${key}]`,
  personType: (key: string) => `[person.${key}]`,
};

describe('booking settings messages', () => {
  it('keeps the Dutch texts the save gates and tests compare with', () => {
    expect(EXTRA_CATEGORY_REQUIRED_MESSAGE).toBe('Kies een categorie voor deze extra.');
    expect(IATA_DEVIATION_WARNING).toMatch(/^Luchtvaartmaatschappijen hanteren: baby 0–1/);
    expect(validatePersonType({ name: '' })).toEqual(['Naam is verplicht.']);
    expect(extraCategoryLabel('excursion')).toBe('Excursie/Ziyarat');
    expect(personTypeCategoryLabel('infant')).toBe('Baby');
    expect(extraCategoryLabel(undefined)).toBe('-');
  });

  it('translates a known message through the catalog it belongs to', () => {
    expect(translateBookingSettingsMessage(EXTRA_CATEGORY_REQUIRED_MESSAGE, translators)).toBe(
      '[categories.extraCategoryRequired]',
    );
    expect(translateBookingSettingsMessage('Naam is verplicht.', translators)).toBe(
      '[person.nameRequired]',
    );
  });

  it('returns an unknown message unchanged', () => {
    expect(translateBookingSettingsMessage('Failed to save settings', translators)).toBe(
      'Failed to save settings',
    );
  });
});
