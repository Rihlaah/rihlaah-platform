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

// Cards #769 and #830: the mails of both steps and their reminders in English and Arabic. Dutch is
// pinned by dutch-golden.test.ts.

const URL = 'https://app.rihlaah.test/hadj/al-noor/hadj-2027/pakket?token=abc';

type Step = 'package_check' | 'details';

async function renderIn(
  locale: 'en' | 'ar',
  step: Step = 'package_check',
  reminder = false,
  missing?: string[],
) {
  const language = await languageFor(locale);
  const params = {
    seasonLabel: 'Hadj mei 2027',
    registrationNumber: 'HJ-2027-0042',
    step,
    reminder,
    missing,
  };
  const html = await renderMail(
    <HajjPackageRequestEmail
      {...params}
      branding={TEST_BRANDING}
      contactName="Ahmed Al-Hassan"
      packageUrl={URL}
      language={language}
    />,
  );
  const subject = hajjPackageRequestSubject({
    ...params,
    language,
  });
  return { html, text: visibleText(html), subject };
}

describe('HajjPackageRequestEmail', () => {
  it('asks in English whether a package was bought, with the personal link', async () => {
    const { html, text, subject } = await renderIn('en');

    expect(subject).toBe('Did you buy a package from us?');
    expect(text).toContain('Dear Ahmed Al-Hassan,');
    expect(text).toContain('Did you buy a package from us for Hadj mei 2027?');
    expect(text).toContain('This link is personal.');
    expect(html).toContain(`href="${URL}"`);
  });

  it('says that it is a reminder', async () => {
    const { text, subject } = await renderIn('en', 'package_check', true);

    expect(subject).toBe('Reminder: did you buy a package from us?');
    expect(text).toContain('We have not received your answer yet.');
  });

  it('asks for the travellers and the confirmation in the mail of step 2', async () => {
    const { text, subject } = await renderIn('en', 'details');

    expect(subject).toBe('Send us the details of your travellers for Hadj mei 2027 (HJ-2027-0042)');
    expect(text).toContain('the details of all travellers and the confirmation from Nusuk');
    expect(text).not.toContain('Did you buy a package');
  });

  it('lists what is missing for a customer who handed the details in already', async () => {
    const { text, subject } = await renderIn('en', 'details', false, ['Fatima: photo']);

    expect(subject).toBe('Some details for Hadj mei 2027 are still missing (HJ-2027-0042)');
    expect(text).toContain('The following is still missing:');
    expect(text).toContain('Fatima: photo');
    expect(text).not.toContain('Keep at hand');
  });

  it('is right-to-left in Arabic with the registration number kept left-to-right', async () => {
    const { html, text } = await renderIn('ar');

    expect(html).toContain('dir="rtl"');
    expect(text).toContain('مرحبا Ahmed Al-Hassan،');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(leftToRightValues(html)).toContain('HJ-2027-0042');
  });
});
