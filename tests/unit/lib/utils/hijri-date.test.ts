import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import { hijriDateText, parseHijriApiDate } from '@/lib/utils/hijri-date';

// Card #703: the Hijri date on the organizer dashboard. Dutch prints the text
// of the date service exactly as before; English and Arabic build it from the
// day, month number and year with their own month names and Western digits.

describe('parseHijriApiDate', () => {
  it('reads the day-month-year string of the date service', () => {
    expect(parseHijriApiDate('05-07-1448')).toEqual({ day: 5, month: 7, year: 1448 });
  });

  it.each([null, undefined, '', 'bogus', '05-13-1448', '00-07-1448', '5/7/1448'])(
    'gives nothing for %s',
    (value) => {
      expect(parseHijriApiDate(value)).toBeNull();
    },
  );
});

async function translatorFor(locale: 'en' | 'ar') {
  const messages = (await import(`@/lib/i18n/messages/${locale}/organization.json`)).default;
  const { createTranslator } = await import('next-intl');
  return createTranslator({
    locale: locale === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-GB',
    messages: { organization: messages },
    namespace: 'organization.dashboard',
  }) as unknown as (key: string, values?: Record<string, string | number>) => string;
}

describe('hijriDateText', () => {
  const parts = { day: 5, month: 7, year: 1448 };
  const serviceText = '05 Rajab 1448 AH';

  it('keeps the Dutch text of the date service word for word', () => {
    const translate = dutchText('organization.dashboard');

    expect(hijriDateText({ locale: 'nl', serviceText, parts, translate })).toBe(serviceText);
  });

  it('writes an English date from the parts', async () => {
    const translate = await translatorFor('en');

    expect(hijriDateText({ locale: 'en', serviceText, parts, translate })).toBe('5 Rajab 1448 AH');
  });

  it('writes an Arabic date with the Arabic month name and Western digits', async () => {
    const translate = await translatorFor('ar');

    expect(hijriDateText({ locale: 'ar', serviceText, parts, translate })).toBe('5 رجب 1448 هـ');
  });

  it('falls back to the text of the service when the parts are unknown', async () => {
    const translate = await translatorFor('ar');

    expect(hijriDateText({ locale: 'ar', serviceText, parts: null, translate })).toBe(serviceText);
  });
});
