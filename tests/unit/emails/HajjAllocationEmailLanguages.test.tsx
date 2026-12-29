import { describe, expect, it } from 'vitest';

import { HajjAllocationEmail, hajjAllocationSubject } from '@/emails/HajjAllocationEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #772: "Welkom op je hadj-reis op [reis]" in English and Arabic. Dutch is pinned by
// dutch-golden.test.ts.

async function renderIn(locale: 'en' | 'ar', dates = true) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <HajjAllocationEmail
      branding={TEST_BRANDING}
      contactName="Ahmed Al-Hassan"
      registrationNumber="HJ-2027-0042"
      tripName="Hadj mei 2027"
      startDate={dates ? '2027-05-10' : null}
      endDate={dates ? '2027-06-01' : null}
      travellerNames={['Ahmed Al-Hassan', 'Fatima Al-Hassan']}
      language={language}
    />,
  );
  return {
    html,
    text: visibleText(html),
    subject: hajjAllocationSubject({ tripName: 'Hadj mei 2027', language }),
  };
}

describe('HajjAllocationEmail', () => {
  it('names the trip and its dates in English', async () => {
    const { text, subject } = await renderIn('en');

    expect(subject).toBe('Welcome to the trip Hadj mei 2027');
    expect(text).toContain('Dear Ahmed Al-Hassan,');
    expect(text).toContain(
      'We have received all your details and you have been added to the trip Hadj mei 2027.',
    );
    expect(text).toContain('10 May 2027');
    expect(text).toContain('1 June 2027');
    expect(text).toContain('Ahmed Al-Hassan, Fatima Al-Hassan');
    expect(text).toContain('What happens next?');
  });

  it('leaves out unknown dates', async () => {
    const { text } = await renderIn('en', false);

    expect(text).not.toContain('Departure');
    expect(text).not.toContain('Return');
  });

  it('is right-to-left in Arabic with the registration number kept left-to-right', async () => {
    const { html, text } = await renderIn('ar');

    expect(html).toContain('dir="rtl"');
    expect(text).toContain('Hadj mei 2027');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(leftToRightValues(html)).toContain('HJ-2027-0042');
  });
});
