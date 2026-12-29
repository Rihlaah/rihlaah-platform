import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import { formatCalendarDate } from '@/lib/i18n/format';
import { formatDateNl } from '@/lib/visa/visa-dates';
import { visaErrorText } from '@/lib/visa/visa-error-text';
import {
  VISA_GENERIC_ERROR_MESSAGE,
  VISA_RPC_ERROR_MESSAGES,
  VisaRpcError,
} from '@/lib/visa/visa-labels';

// Card #703: the pilgrim page shows a visa failure in the reader's language;
// in Dutch it must read exactly like the message the visa library holds.

const translate = dutchText('pilgrims.visas');

describe('visaErrorText', () => {
  it.each(Object.entries(VISA_RPC_ERROR_MESSAGES))('keeps the Dutch text of %s', (code, text) => {
    expect(visaErrorText(new VisaRpcError(code), translate, 'saveFailed')).toBe(text);
  });

  it('keeps the generic Dutch text for an unknown code', () => {
    expect(visaErrorText(new VisaRpcError('whatever'), translate, 'saveFailed')).toBe(
      VISA_GENERIC_ERROR_MESSAGE,
    );
  });

  it('passes a raw technical error through and falls back for a non-error', () => {
    expect(visaErrorText(new Error('boom'), translate, 'saveFailed')).toBe('boom');
    expect(visaErrorText('x', translate, 'saveFailed')).toBe(
      'Het visum kon niet worden opgeslagen.',
    );
  });
});

describe('visa dates', () => {
  it('shows the Dutch numeric date exactly like formatDateNl', () => {
    for (const iso of ['2099-01-15', '2027-12-01', '2026-02-28']) {
      expect(formatCalendarDate(iso, 'nl', 'numeric')).toBe(formatDateNl(iso));
    }
  });
});
