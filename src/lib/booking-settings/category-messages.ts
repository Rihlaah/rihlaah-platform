import { knownMessages } from '@/lib/i18n/known-messages';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the booking-settings validation messages are Dutch constants (the
// save gates and the tests compare with them). A screen shows them in the
// reader's language through the translators of the three catalogs below.

const categoryMessages = knownMessages('trips.categories.messages', [
  'iataWarning',
  'personCategoryRequired',
  'extraCategoryRequired',
  'minAgeRequired',
  'ageNotWhole',
  'maxBelowMin',
]);
const backendMessages = knownMessages('trips.categories.backend', [
  'personTypeCategoryInvalid',
  'personTypeAgeInvalid',
  'extraCategoryInvalid',
  'validationError',
]);
const personTypeMessages = knownMessages('trips.personTypeMessages', [
  'nameRequired',
  'amountInvalid',
  'placesInvalid',
  'fixedNoPlaces',
  'discountNeedsPlace',
]);

export interface BookingSettingsTranslators {
  /** Namespace trips.categories.messages */
  categories: Translate;
  /** Namespace trips.categories.backend */
  backend: Translate;
  /** Namespace trips.personTypeMessages */
  personType: Translate;
}

/** A booking-settings message in the reader's language; a text we do not know is returned unchanged. */
export function translateBookingSettingsMessage(
  message: string,
  translators: BookingSettingsTranslators,
): string {
  const fromCategories = categoryMessages.translate(message, translators.categories);
  const fromBackend = backendMessages.translate(fromCategories, translators.backend);
  return personTypeMessages.translate(fromBackend, translators.personType);
}
