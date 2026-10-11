import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import { AccountActivationReminderEmail } from '@/emails/AccountActivationReminderEmail';

import type { EmailBranding } from '@/emails/EmailLayout';

const branding: EmailBranding = {
  logoUrl: 'https://cdn.rihlaah.com/org-logo.png',
  headerBackgroundColor: '#123456',
  buttonColor: '#654321',
  companyName: 'Test Reisbureau',
  companyEmail: 'info@test.nl',
  companyPhone: '+31612345678',
};

const baseProps = {
  firstName: 'Ahmed',
  tripName: 'Umrah 2026',
  loginLink: 'com.rihlaah.app://reset-callback/',
  daysUntilTrip: 3,
  branding,
};

describe('AccountActivationReminderEmail — app download badges', () => {
  it('shows both store badges so pilgrims can install the app before logging in', async () => {
    const html = await render(<AccountActivationReminderEmail {...baseProps} />);

    expect(html).toContain('app-store-badge.png');
    expect(html).toContain('google-play-badge.png');
    expect(html).toContain('app-store-qr.png');
    expect(html).toContain('google-play-qr.png');
    expect(html).toContain('https://apps.apple.com/nl/app/rihlaah/id6812510459');
    expect(html).toContain('https://play.google.com/store/apps/details?id=com.rihlaah.app');
  });

  it('keeps the existing trip-urgency copy and login CTA', async () => {
    const html = await render(<AccountActivationReminderEmail {...baseProps} />);

    expect(html).toContain('Umrah 2026');
    expect(html).toContain(baseProps.loginLink);
    expect(html).toContain('Inloggen');
  });

  it('never renders an inline <svg>', async () => {
    const html = await render(<AccountActivationReminderEmail {...baseProps} />);

    expect(html).not.toContain('<svg');
  });
});
