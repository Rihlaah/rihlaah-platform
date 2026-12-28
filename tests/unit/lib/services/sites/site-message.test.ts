import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #757: who receives a site form message, and what happens when nobody or the mail fails.

const mocks = vi.hoisted(() => ({
  findOrganizationMailTarget: vi.fn(),
  sendSiteFormMessage: vi.fn(),
}));

vi.mock('@/lib/repositories/sites/site-organization-repository', () => ({
  findOrganizationMailTarget: mocks.findOrganizationMailTarget,
}));
vi.mock('@/lib/email/site-form-message', () => ({
  sendSiteFormMessage: mocks.sendSiteFormMessage,
}));

const { sendSiteMessage } = await import('@/lib/services/sites/site-message');

const ORGANIZATION_ID = 'org-1';
const request = {
  form: 'contact' as const,
  form_title: 'Contactformulier',
  fields: [{ label: 'Voornaam', value: 'Jan' }],
};

function organization(overrides: Record<string, unknown> = {}) {
  return {
    company_name: 'Demo Travel',
    contact_email: 'contact@demo.nl',
    email: 'info@demo.nl',
    ...overrides,
  };
}

beforeEach(() => {
  mocks.findOrganizationMailTarget.mockReset().mockResolvedValue(organization());
  mocks.sendSiteFormMessage.mockReset().mockResolvedValue({ success: true });
});

describe('sendSiteMessage', () => {
  it('sends to the contact email of the organization', async () => {
    const outcome = await sendSiteMessage({ organizationId: ORGANIZATION_ID, request });

    expect(outcome).toBe('sent');
    expect(mocks.findOrganizationMailTarget).toHaveBeenCalledWith(ORGANIZATION_ID);
    expect(mocks.sendSiteFormMessage).toHaveBeenCalledWith({
      to: 'contact@demo.nl',
      organizationId: ORGANIZATION_ID,
      organizationName: 'Demo Travel',
      request,
    });
  });

  it.each([null, '', '   '])(
    'falls back to the email when the contact email is %j',
    async (empty) => {
      mocks.findOrganizationMailTarget.mockResolvedValue(organization({ contact_email: empty }));

      await sendSiteMessage({ organizationId: ORGANIZATION_ID, request });

      expect(mocks.sendSiteFormMessage.mock.calls[0]![0].to).toBe('info@demo.nl');
    },
  );

  it('is not configured when the organization has no address', async () => {
    mocks.findOrganizationMailTarget.mockResolvedValue(
      organization({ contact_email: null, email: ' ' }),
    );

    const outcome = await sendSiteMessage({ organizationId: ORGANIZATION_ID, request });

    expect(outcome).toBe('not_configured');
    expect(mocks.sendSiteFormMessage).not.toHaveBeenCalled();
  });

  it('is not configured when the organization is unknown', async () => {
    mocks.findOrganizationMailTarget.mockResolvedValue(null);

    expect(await sendSiteMessage({ organizationId: ORGANIZATION_ID, request })).toBe(
      'not_configured',
    );
  });

  it('reports a failed delivery', async () => {
    mocks.sendSiteFormMessage.mockResolvedValue({ success: false });

    expect(await sendSiteMessage({ organizationId: ORGANIZATION_ID, request })).toBe(
      'delivery_failed',
    );
  });

  it('uses a generic sender name when the organization has no name', async () => {
    mocks.findOrganizationMailTarget.mockResolvedValue(organization({ company_name: null }));

    await sendSiteMessage({ organizationId: ORGANIZATION_ID, request });

    expect(mocks.sendSiteFormMessage.mock.calls[0]![0].organizationName).toBe('Rihlaah');
  });
});
