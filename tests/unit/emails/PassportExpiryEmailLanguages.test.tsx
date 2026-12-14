import { describe, expect, it } from 'vitest';

import { classifyLinkExpiry, linkExpiryText } from '@/lib/email/link-expiry';
import { PassportExpiryEmail, passportExpirySubject } from '@/emails/PassportExpiryEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the passport expiry mails in English and Arabic. Dutch is pinned
// by dutch-golden.test.ts.

const LINK = 'https://app.rihlaah.test/passport?token=abc';

async function renderIn(
  locale: 'en' | 'ar',
  props: Partial<React.ComponentProps<typeof PassportExpiryEmail>> = {},
) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <PassportExpiryEmail
      pilgrimName="Ahmed Al-Hassan"
      tripName="Umrah 2027"
      passportExpiryDate="1 March 2027"
      requiredExpiryDate="5 July 2027"
      branding={TEST_BRANDING}
      language={language}
      {...props}
    />,
  );
  return { html, text: visibleText(html), language };
}

describe('PassportExpiryEmail in English', () => {
  it('writes the alert for the pilgrim', async () => {
    const { text, language } = await renderIn('en');

    expect(passportExpirySubject({ variant: 'alert', tripName: 'Umrah 2027', language })).toBe(
      'Action required: passport expires too soon for Umrah 2027',
    );
    expect(text).toContain('Dear Ahmed Al-Hassan,');
    expect(text).toContain('Passport valid until');
    expect(text).toContain('1 March 2027');
    expect(text).toContain('your passport is not valid for long enough for this trip.');
    expect(text).toContain('As soon as you have a new passport');
  });

  it('writes the reminder for the main booker about a dependent, with the link', async () => {
    const { text, language } = await renderIn('en', {
      mainBookerName: 'Fatima',
      variant: 'reminder',
      updateLink: LINK,
      linkExpiresText: 'in 7 days',
    });

    expect(
      passportExpirySubject({
        variant: 'reminder',
        tripName: 'Umrah 2027',
        dependentName: 'Ahmed Al-Hassan',
        language,
      }),
    ).toBe('Reminder: update the passport details of Ahmed Al-Hassan for Umrah 2027');
    expect(text).toContain('Dear Fatima,');
    expect(text).toContain('The passport details of Ahmed Al-Hassan for Umrah 2027');
    expect(text).toContain('Update passport details');
    expect(text).toContain('The link expires in 7 days.');
  });

  it('greets a main booker without a name with the translated fallback', async () => {
    const { text } = await renderIn('en', { mainBookerName: '' });

    expect(text).toContain('Dear main booker,');
  });
});

describe('PassportExpiryEmail in Arabic', () => {
  it('is right-to-left, with the dates and names isolated', async () => {
    const { html, text } = await renderIn('ar', {
      mainBookerName: '',
      updateLink: LINK,
      linkExpiresText: 'بعد 7 أيام',
    });

    expect(html).toContain('dir="rtl"');
    expect(text).toContain('مرحبا صاحب الحجز الرئيسي،');
    expect(text).toContain('جواز السفر ساري حتى');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(html).toContain('<bdi>Ahmed Al-Hassan</bdi>');
    expect(html).toContain('<bdi>1 March 2027</bdi>');
  });
});

describe('link expiry text', () => {
  const NOW = new Date('2027-01-01T12:00:00Z');
  const inHours = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString();

  it.each([
    [200, { unit: 'days', count: 8 }],
    [47, { unit: 'hours', count: 47 }],
    [0.5, { unit: 'soon' }],
  ])('classifies a link that expires in %s hours', (hours, expected) => {
    expect(classifyLinkExpiry(inHours(hours), NOW)).toEqual(expected);
  });

  it('writes the expiry in English and Arabic', async () => {
    const english = await languageFor('en');
    const arabic = await languageFor('ar');

    expect(linkExpiryText(english, inHours(200), NOW)).toBe('in 8 days');
    expect(linkExpiryText(english, inHours(10), NOW)).toBe('in 10 hours');
    expect(linkExpiryText(english, inHours(0.5), NOW)).toBe('within an hour');
    expect(linkExpiryText(arabic, inHours(200), NOW)).toBe('بعد 8 أيام');
    expect(linkExpiryText(arabic, inHours(2), NOW)).toBe('بعد ساعتين');
  });
});
