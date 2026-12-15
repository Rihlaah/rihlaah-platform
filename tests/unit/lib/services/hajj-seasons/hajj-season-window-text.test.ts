import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { describeRegistrationWindow } from '@/lib/services/hajj-seasons/hajj-season-window-text';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #683: the registration window as one line. Empty ends mean "no limit".
// Card #703: in the language of the reader; Arabic keeps Western digits.

async function describeIn(locale: EnabledLocale, opensAt: string | null, closesAt: string | null) {
  const translate = await translatorFor(locale, 'hajjSeasons.window');
  return describeRegistrationWindow({ opensAt, closesAt }, { translate, locale });
}

describe('describeRegistrationWindow', () => {
  it('says there is no limit when neither end is set', async () => {
    expect(await describeIn('nl', null, null)).toBe('Geen begin- of einddatum');
  });

  it('names an open start, an open end and both', async () => {
    expect(await describeIn('nl', '2027-04-10T18:00', null)).toBe('Vanaf 10 april 2027 18:00');
    expect(await describeIn('nl', null, '2027-05-01T09:30')).toBe('Tot 1 mei 2027 09:30');
    expect(await describeIn('nl', '2027-04-10T18:00', '2027-05-01T09:30')).toBe(
      '10 april 2027 18:00 – 1 mei 2027 09:30',
    );
  });

  it('speaks English', async () => {
    expect(await describeIn('en', '2027-04-10T18:00', null)).toBe('From 10 April 2027 18:00');
    expect(await describeIn('en', null, null)).toBe('No start or end date');
  });

  it('speaks Arabic with Western digits', async () => {
    const line = await describeIn('ar', null, '2027-05-01T09:30');

    expect(line.startsWith('حتى ')).toBe(true);
    expect(line).toContain('2027');
    expect(line).toContain('09:30');
    expect(line).not.toMatch(/[٠-٩]/);
  });
});
