import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import { HajjRegistrationNotificationEmail } from '@/emails/HajjRegistrationNotificationEmail';

import type { EmailBranding } from '@/emails/EmailLayout';

// Card #683: no link to the organiser dashboard while that page does not exist.

const branding: EmailBranding = {
  logoUrl: 'https://cdn.rihlaah.com/org-logo.png',
  headerBackgroundColor: '#123456',
  buttonColor: '#654321',
  companyName: 'Test Reisbureau',
  companyEmail: 'info@test.nl',
  companyPhone: '+31612345678',
};

const baseProps = {
  branding,
  registrationNumber: 'HAJ-2027-0001',
  seasonLabel: 'Hadj 2027',
  contactName: 'Ahmed Jansen',
  contactEmail: 'ahmed@example.nl',
  contactPhone: '+31612345678',
  companionsLabel: '2 medereizigers',
};

describe('HajjRegistrationNotificationEmail', () => {
  it('shows the registration data without button or dashboard sentence when there is no dashboard link', async () => {
    const html = await render(<HajjRegistrationNotificationEmail {...baseProps} />);

    expect(html).toContain('HAJ-2027-0001');
    expect(html).toContain('ahmed@example.nl');
    expect(html).toContain('2 medereizigers');
    expect(html).not.toContain('/dashboard/');
    expect(html).not.toContain('Log in op Rihlaah');
    expect(html).not.toContain('Bekijk de registratie');
  });

  it('treats a null dashboard link the same way', async () => {
    const html = await render(
      <HajjRegistrationNotificationEmail {...baseProps} dashboardUrl={null} />,
    );

    expect(html).not.toContain('/dashboard/');
    expect(html).not.toContain('Log in op Rihlaah');
  });

  it('keeps the button and the login sentence when the dashboard link is given', async () => {
    const dashboardUrl = 'https://app.rihlaah.com/dashboard/organisator/hadj/registraties/abc';
    const html = await render(
      <HajjRegistrationNotificationEmail {...baseProps} dashboardUrl={dashboardUrl} />,
    );

    expect(html).toContain(dashboardUrl);
    expect(html).toContain('Bekijk de registratie');
    expect(html).toContain('Log in op Rihlaah');
  });
});
