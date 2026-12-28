import { describe, expect, it } from 'vitest';

import {
  HajjRegistrationConfirmationEmail,
  hajjRegistrationSubject,
} from '@/emails/HajjRegistrationConfirmationEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the Hajj registration confirmation in English and Arabic. Dutch is
// pinned by dutch-golden.test.ts.

async function renderIn(
  locale: 'en' | 'ar',
  companionCount?: number,
  missingPhotos?: ('photo_path' | 'passport_path')[],
) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <HajjRegistrationConfirmationEmail
      branding={TEST_BRANDING}
      contactName="Ahmed Al-Hassan"
      registrationNumber="HJ-2027-0042"
      seasonLabel="Hadj mei 2027"
      hijriYear={1448}
      companionsLabel="2 medereizigers"
      companionCount={companionCount}
      missingPhotos={missingPhotos}
      nextStepUrl="https://app.rihlaah.test/hadj/2027#na-aanmelding"
      language={language}
    />,
  );
  return { html, text: visibleText(html), language };
}

describe('HajjRegistrationConfirmationEmail', () => {
  it('writes the English mail with the companions counted in English', async () => {
    const { text, language } = await renderIn('en', 2);

    expect(
      hajjRegistrationSubject({
        seasonLabel: 'Hadj mei 2027',
        registrationNumber: 'HJ-2027-0042',
        language,
      }),
    ).toBe('Your pre-registration for Hadj mei 2027 (HJ-2027-0042)');
    expect(text).toContain('Dear Ahmed Al-Hassan,');
    expect(text).toContain('Hadj mei 2027 · 1448 AH');
    expect(text).toContain('2 travel companions');
    expect(text).toContain('Continue with step 2');
  });

  it('says which photo is still needed, only when one failed to upload', async () => {
    const { text } = await renderIn('en', 0, ['passport_path']);
    expect(text).toContain('we do not have the photo of your passport yet');
    expect((await renderIn('en', 0)).text).not.toContain('Please note');
  });

  it.each([
    [0, 'no travel companions'],
    [1, '1 travel companion'],
  ])('counts %i companions in English', async (count, expected) => {
    const { text } = await renderIn('en', count);

    expect(text).toContain(expected);
  });

  it('keeps the Dutch companions text when no count is given', async () => {
    const { text } = await renderIn('en');

    expect(text).toContain('2 medereizigers');
  });

  it('is right-to-left in Arabic with the registration number kept left-to-right', async () => {
    const { html, text } = await renderIn('ar', 2);

    expect(html).toContain('dir="rtl"');
    expect(text).toContain('مرحبا Ahmed Al-Hassan،');
    expect(text).toContain('مرافقان');
    expect(text).toContain('1448 هـ');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(leftToRightValues(html)).toContain('HJ-2027-0042');
  });
});
