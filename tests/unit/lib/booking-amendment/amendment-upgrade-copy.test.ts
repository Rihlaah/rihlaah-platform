import { createTranslator } from 'next-intl';

import { describe, expect, it } from 'vitest';

import { errorText, refusalText } from '@/lib/booking-amendment/amendment-copy';
import arBookings from '@/lib/i18n/messages/ar/bookings.json';
import enBookings from '@/lib/i18n/messages/en/bookings.json';
import nlBookings from '@/lib/i18n/messages/nl/bookings.json';

import type { AmendmentText } from '@/lib/booking-amendment/amendment-text';
import type { Translate } from '@/lib/i18n/translate';

// Card #812: the sentence of the contract for HOTEL_UPGRADE_WHOLE_BOOKING, in every language.

const SENTENCES = {
  nl: [
    'nl-NL',
    nlBookings,
    'Een hotelupgrade geldt voor de hele boeking: iedereen met een bed krijgt de upgrade.',
  ],
  en: [
    'en',
    enBookings,
    'A hotel upgrade applies to the whole booking: everyone with a bed gets the upgrade.',
  ],
  ar: ['ar', arBookings, 'ترقية الفندق تشمل الحجز كله: كل من له سرير يحصل على الترقية.'],
} as const;

function textIn(language: keyof typeof SENTENCES): AmendmentText {
  const [tag, bookings] = SENTENCES[language];
  const translate = createTranslator({
    locale: tag,
    messages: { bookings },
    namespace: 'bookings.amend',
  }) as unknown as Translate;
  return { translate, locale: language };
}

describe.each(Object.keys(SENTENCES) as Array<keyof typeof SENTENCES>)(
  'the whole-booking refusal in %s',
  (language) => {
    const sentence = SENTENCES[language][2];

    it('words the issue of the preview', () => {
      expect(
        errorText({ code: 'HOTEL_UPGRADE_WHOLE_BOOKING', extras: ['Upgrade'] }, textIn(language)),
      ).toBe(sentence);
    });

    it('words the code of the database instead of its English detail', () => {
      expect(refusalText('HOTEL_UPGRADE_WHOLE_BOOKING', 'English detail', textIn(language))).toBe(
        sentence,
      );
    });
  },
);
