import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import { AccountActivationEmail } from '@/emails/AccountActivationEmail';

import type { EmailBranding } from '@/emails/EmailLayout';

const orgBranding: EmailBranding = {
  logoUrl: 'https://cdn.rihlaah.com/org-logo.png',
  headerBackgroundColor: '#123456',
  buttonColor: '#654321',
  companyName: 'Test Reisbureau',
  companyEmail: 'info@test.nl',
  companyPhone: '+31612345678',
};

const baseProps = {
  firstName: 'Ahmed',
  activationLink: 'https://app.rihlaah.com/activate?token=abc',
  branding: orgBranding,
};

describe('AccountActivationEmail — audience branding', () => {
  it('keeps the organizer/guide fallback branding when isOrganizer is omitted and there is no trip (back-compat)', async () => {
    const html = await render(<AccountActivationEmail {...baseProps} tripName={undefined} />);

    // resolveOrganizerBranding forces the generic Rihlaah look.
    expect(html).toContain('Rihlaah');
    expect(html).not.toContain(orgBranding.companyName);
  });

  it('keeps the pilgrim organization branding when isOrganizer=false, even without trip data', async () => {
    const html = await render(
      <AccountActivationEmail {...baseProps} tripName={undefined} isOrganizer={false} />,
    );

    expect(html).toContain(orgBranding.companyName);
  });

  it('uses the pilgrim organization branding for a pilgrim with a trip', async () => {
    const html = await render(
      <AccountActivationEmail {...baseProps} tripName="Umrah 2026" isOrganizer={false} />,
    );

    expect(html).toContain(orgBranding.companyName);
    expect(html).toContain('Umrah 2026');
  });

  it('forces the generic Rihlaah branding when isOrganizer=true, even if a tripName is passed', async () => {
    const html = await render(
      <AccountActivationEmail {...baseProps} tripName="Umrah 2026" isOrganizer={true} />,
    );

    expect(html).not.toContain(orgBranding.companyName);
  });

  it('still renders the working activation link in every variant', async () => {
    const html = await render(
      <AccountActivationEmail {...baseProps} tripName={undefined} isOrganizer={false} />,
    );

    expect(html).toContain(baseProps.activationLink);
  });
});
