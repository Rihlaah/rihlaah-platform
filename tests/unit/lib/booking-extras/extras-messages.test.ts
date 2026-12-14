import { describe, expect, it } from 'vitest';

import { EXTRAS_ERROR_CODES } from '@/lib/booking-extras/extras-assignment';
import { translateExtrasMessage } from '@/lib/booking-extras/extras-messages';
import {
  EXTRAS_FALLBACK_ERROR,
  EXTRAS_SAVED_MESSAGE,
} from '@/lib/booking-extras/organizer-extras-edit';
import { API_ERROR_CODES } from '@/lib/helpers/api-error';
import { dutchText } from '@/lib/i18n/dutch-text';

// Card #703: the Dutch extras sentences of the helpers equal the nl catalog.

const translate = dutchText('pilgrims.bookingExtras');

describe('translateExtrasMessage', () => {
  it.each(EXTRAS_ERROR_CODES)('keeps the Dutch sentence of %s in the nl catalog', (code) => {
    const message = API_ERROR_CODES[code].message;
    expect(translateExtrasMessage(message, (key) => `[${key}]`)).toBe(`[errors.${code}]`);
    expect(translate(`errors.${code}`)).toBe(message);
  });

  it('keeps the saved and fallback sentences in the nl catalog', () => {
    expect(translate('saved')).toBe(EXTRAS_SAVED_MESSAGE);
    expect(translate('errors.fallback')).toBe(EXTRAS_FALLBACK_ERROR);
  });

  it('passes an unknown message through', () => {
    expect(translateExtrasMessage('duplicate key', translate)).toBe('duplicate key');
  });
});
