import { describe, expect, it } from 'vitest';

import {
  HajjPackageRequestEmail,
  hajjPackageRequestSubject,
} from '@/emails/HajjPackageRequestEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #769: the "pakketgegevens doorgeven" mail and its reminder in English and Arabic. Dutch is
// pinned by dutch-golden.test.ts.

const URL = 'https://app.rihlaah.test/hadj/al-noor/hadj-2027/pakket?token=abc';

async function renderIn(locale: 'en' | 'ar', reminder = false) {
  const language = await languageFor(locale);
  const params = { seasonLabel: 'Hadj mei 2027', registrationNumber: 'HJ-2027-0042', reminder };
  const html = await renderMail(
    <HajjPackageRequestEmail
      {...params}
      branding={TEST_BRANDING}
      contactName="Ahmed Al-Hassan"
      packageUrl={URL}
      language={language}
    />,
  );
  const subject = hajjPackageRequestSubject({ ...params, language });
  return { html, text: visibleText(html), subject };
}

describe('HajjPackageRequestEmail', () => {
  it('asks for the package details in English with the personal link', async () => {
    const { html, text, subject } = await renderIn('en');

    expect(subject).toBe('Send us your package details for Hadj mei 2027 (HJ-2027-0042)');
    expect(text).toContain('Dear Ahmed Al-Hassan,');
    expect(text).toContain('Reizen Al Noor asks you to send your package details');
    expect(text).toContain('This link is personal.');
    expect(html).toContain(`href="${URL}"`);
  });

  it('says that it is a reminder', async () => {
    const { text, subject } = await renderIn('en', true);

    expect(subject).toBe('Reminder: send us your package details for Hadj mei 2027 (HJ-2027-0042)');
    expect(text).toContain('You have not sent your package details');
  });

  it('is right-to-left in Arabic with the registration number kept left-to-right', async () => {
    const { html, text } = await renderIn('ar');

    expect(html).toContain('dir="rtl"');
    expect(text).toContain('مرحبا Ahmed Al-Hassan،');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(leftToRightValues(html)).toContain('HJ-2027-0042');
  });
});
