import { describe, expect, it } from 'vitest';

import { AccountActivationEmail, accountActivationSubject } from '@/emails/AccountActivationEmail';
import {
  AccountActivationReminderEmail,
  activationReminderSubject,
} from '@/emails/AccountActivationReminderEmail';
import { GuideAddedEmail, guideAddedSubject } from '@/emails/GuideAddedEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the account mails (activation, activation reminder, guide added)
// in English and Arabic. Dutch is pinned by dutch-golden.test.ts.

const LINK = 'https://app.rihlaah.test/activate?token=abc';

async function activation(locale: 'en' | 'ar', props: Record<string, unknown> = {}) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <AccountActivationEmail
      firstName="Fatima"
      activationLink={LINK}
      branding={TEST_BRANDING}
      isOrganizer={false}
      language={language}
      {...props}
    />,
  );
  return { html, text: visibleText(html), language };
}

async function reminder(locale: 'en' | 'ar', daysUntilTrip: number) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <AccountActivationReminderEmail
      firstName="Fatima"
      tripName="Umrah 2027"
      loginLink="https://app.rihlaah.test/login"
      daysUntilTrip={daysUntilTrip}
      branding={TEST_BRANDING}
      language={language}
    />,
  );
  return { html, text: visibleText(html), language };
}

describe('AccountActivationEmail', () => {
  it('writes the pilgrim mail with the trip and its period in English', async () => {
    const { text, language } = await activation('en', {
      tripName: 'Umrah 2027',
      tripStartDate: '5 January 2027',
      tripEndDate: '19 January 2027',
    });

    expect(accountActivationSubject('Umrah 2027', language)).toBe(
      'Activate your account for Umrah 2027',
    );
    expect(text).toContain('Dear Fatima,');
    expect(text).toContain(
      'Your trip Umrah 2027 is coming up soon (from 5 January 2027 to 19 January 2027).',
    );
    expect(text).toContain('Download the Rihlaah app');
    expect(text).toContain('After activation you can:');
    expect(text).toContain('• View your trip schedule');
  });

  it('writes the organizer mail without the app block', async () => {
    const { text } = await activation('en', { isOrganizer: true });

    expect(text).toContain('We have created a personal account for you');
    expect(text).toContain('• Manage trips and bookings');
    expect(text).not.toContain('Download the Rihlaah app');
  });

  it('is right-to-left in Arabic with the link and the store names kept left-to-right', async () => {
    const { html, text, language } = await activation('ar', { tripName: 'Umrah 2027' });

    expect(accountActivationSubject(undefined, language)).toBe('تفعيل حسابك في Rihlaah');
    expect(html).toContain('dir="rtl"');
    expect(text).toContain('مرحبا Fatima،');
    expect(text).toContain('تنزيل تطبيق Rihlaah');
    expect(text).toContain('App Store');
    expect(text).toContain('Google Play');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    expect(html).toContain(`<span dir="ltr"`);
  });
});

describe('AccountActivationReminderEmail', () => {
  it.each([
    [0, 'Log in for your Umrah 2027 trip — you depart today!', 'starts today!'],
    [1, 'Log in for your Umrah 2027 trip — you depart tomorrow!', 'starts tomorrow.'],
    [5, 'Log in for your Umrah 2027 trip — 5 days to go', 'starts in 5 days.'],
  ])('writes the English mail %i days before the trip', async (days, subject, sentence) => {
    const { text, language } = await reminder('en', days);

    expect(
      activationReminderSubject({ tripName: 'Umrah 2027', daysUntilTrip: days, language }),
    ).toBe(subject);
    expect(text).toContain(sentence);
    expect(text).toContain('Why logging in matters:');
  });

  it('counts the days with the Arabic plural forms', async () => {
    const language = await languageFor('ar');
    const subjectFor = (days: number) =>
      activationReminderSubject({ tripName: 'Umrah 2027', daysUntilTrip: days, language });

    expect(subjectFor(2)).toContain('يومان');
    expect(subjectFor(5)).toContain('5 أيام');
    expect(subjectFor(12)).toContain('12 يوما');
  });

  it('is right-to-left in Arabic', async () => {
    const { html, text } = await reminder('ar', 5);

    expect(html).toContain('dir="rtl"');
    expect(text).toContain('لماذا تسجيل الدخول مهم:');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
  });
});

describe('GuideAddedEmail', () => {
  async function guideAdded(locale: 'en' | 'ar') {
    const language = await languageFor(locale);
    const html = await renderMail(
      <GuideAddedEmail
        firstName="Yusuf"
        organizationName="Reizen Al Noor"
        branding={TEST_BRANDING}
        language={language}
      />,
    );
    return { html, text: visibleText(html), language };
  }

  it('writes the English mail', async () => {
    const { text, language } = await guideAdded('en');

    expect(guideAddedSubject('Reizen Al Noor', language)).toBe(
      'You have been added as a guide at Reizen Al Noor',
    );
    expect(text).toContain('The organisation Reizen Al Noor has added you as a guide');
    expect(text).toContain("Click 'Forgot password' on the login page.");
  });

  it('writes the Arabic mail right-to-left with the organisation name isolated', async () => {
    const { html, text } = await guideAdded('ar');

    expect(html).toContain('dir="rtl"');
    expect(html).toContain('<bdi>Reizen Al Noor</bdi>');
    expect(text).toContain('قامت الشركة Reizen Al Noor بإضافتك كمرشد');
  });
});
