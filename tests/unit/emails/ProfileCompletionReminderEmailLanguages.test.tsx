import { describe, expect, it } from 'vitest';

import {
  getUrgencyInfo,
  ProfileCompletionReminderEmail,
  profileReminderSubject,
} from '@/emails/ProfileCompletionReminderEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the profile completion reminder in English and Arabic. Dutch is
// pinned by dutch-golden.test.ts.

async function renderIn(locale: 'en' | 'ar', expiresInHours: number) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <ProfileCompletionReminderEmail
      customerName="Fatima Al-Hassan"
      bookingNumber="RIH-2026-0042"
      completionLink="https://app.rihlaah.test/complete?token=abc"
      expiresInHours={expiresInHours}
      branding={TEST_BRANDING}
      language={language}
    />,
  );
  return { html, text: visibleText(html), language };
}

describe('ProfileCompletionReminderEmail in English', () => {
  it.each([
    [10, 'Urgent: We need your details for your booking!', 'Urgent: Less than 24 hours left'],
    [30, 'Action required: Link expires within 2 days', 'Action required'],
    [100, 'Reminder: We need your details for booking RIH-2026-0042', 'Reminder'],
  ])('writes the subject and title %i hours before expiry', async (hours, subject, header) => {
    const language = await languageFor('en');

    expect(profileReminderSubject(hours, 'RIH-2026-0042', language)).toBe(subject);
    expect(getUrgencyInfo(hours, 'RIH-2026-0042', language).headerTitle).toBe(header);
  });

  it('warns that the link expires, in hours', async () => {
    const { text } = await renderIn('en', 10.2);

    expect(text).toContain('Please note: This link expires within 11 hours.');
    expect(text).toContain('• Select the room type for each pilgrim');
    expect(text).toContain('contact us at info@alnoor.test or call +31201234567.');
  });

  it('has no expiry warning in the plain reminder', async () => {
    const { text } = await renderIn('en', 100);

    expect(text).not.toContain('Please note: This link expires');
    expect(text).toContain(
      'we would appreciate it if you could complete this as soon as possible.',
    );
  });
});

describe('ProfileCompletionReminderEmail in Arabic', () => {
  it('is right-to-left with the contact details kept left-to-right', async () => {
    const { html, text } = await renderIn('ar', 10);

    expect(html).toContain('dir="rtl"');
    expect(text).toContain('مرحبا Fatima Al-Hassan،');
    expect(text).toContain('عاجل: أقل من 24 ساعة متبقية');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    const isolated = leftToRightValues(html);
    expect(isolated).toContain('info@alnoor.test');
    expect(isolated).toContain('+31201234567');
  });

  it('counts the hours with the Arabic plural forms', async () => {
    const { text } = await renderIn('ar', 2);

    expect(text).toContain('ينتهي هذا الرابط خلال ساعتين');
  });
});
