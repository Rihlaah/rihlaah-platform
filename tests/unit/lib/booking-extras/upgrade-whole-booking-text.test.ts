import { describe, expect, it } from 'vitest';

import { API_ERROR_CODES } from '@/lib/helpers/api-error';
import { loadMessages } from '@/lib/i18n/messages/load-messages';

// Card #811: platform and admin show the same sentence for HOTEL_UPGRADE_WHOLE_BOOKING.
const SENTENCES = {
  nl: 'Een hotelupgrade geldt voor de hele boeking: iedereen met een bed krijgt de upgrade.',
  en: 'A hotel upgrade applies to the whole booking: everyone with a bed gets the upgrade.',
  ar: 'ترقية الفندق تشمل الحجز كله: كل من له سرير يحصل على الترقية.',
} as const;

type ApiErrors = { bookings: { apiErrors: Record<string, string> } };

describe('the refusal of a partial hotel upgrade (card #811)', () => {
  it('is a bad request with the Dutch sentence', () => {
    expect(API_ERROR_CODES.HOTEL_UPGRADE_WHOLE_BOOKING).toEqual({
      status: 400,
      message: SENTENCES.nl,
    });
  });

  it.each(Object.entries(SENTENCES))('is worded in %s', async (locale, sentence) => {
    const messages = (await loadMessages(locale as keyof typeof SENTENCES)) as unknown as ApiErrors;

    expect(messages.bookings.apiErrors.HOTEL_UPGRADE_WHOLE_BOOKING).toBe(sentence);
  });
});
