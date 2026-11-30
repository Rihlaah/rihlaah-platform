import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sendGuideEmail } from '@/lib/services/guide/guide-email-handler';

const mocks = vi.hoisted(() => ({
  issueActivationLinkForAuthUser: vi.fn(),
  sendBrandedGuideActivationEmail: vi.fn(),
  sendBrandedGuideAddedEmail: vi.fn(),
  sendAlert: vi.fn(),
}));

vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLinkForAuthUser: mocks.issueActivationLinkForAuthUser,
}));
vi.mock('@/lib/email', () => ({
  sendBrandedGuideActivationEmail: mocks.sendBrandedGuideActivationEmail,
  sendBrandedGuideAddedEmail: mocks.sendBrandedGuideAddedEmail,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: vi.fn(async () => ({ branding: { companyName: 'Org' } })),
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: { company_name: 'Org' } }) }),
      }),
    }),
  }),
}));

const INPUT = {
  organizationId: 'org-1',
  authUserId: 'auth-1',
  email: 'guide@example.com',
  firstName: 'Yusuf',
  shouldSendActivation: true,
};
const LINK = 'https://app.rihlaah.com/activeren?token=abc';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.sendBrandedGuideActivationEmail.mockResolvedValue({ success: true });
  mocks.sendBrandedGuideAddedEmail.mockResolvedValue({ success: true });
});

describe('sendGuideEmail (card #618)', () => {
  it('mails an /activeren token link, never a Supabase recovery link', async () => {
    mocks.issueActivationLinkForAuthUser.mockResolvedValue({
      kind: 'issued',
      link: LINK,
      expiresAt: '2026-12-10T00:00:00Z',
    });

    const message = await sendGuideEmail(INPUT);

    expect(message).toBe('Begeleider aangemaakt en activatiemail verstuurd.');
    expect(mocks.issueActivationLinkForAuthUser).toHaveBeenCalledWith('auth-1', 'org-1');
    const mail = mocks.sendBrandedGuideActivationEmail.mock.calls[0][0];
    expect(mail.activationLink).toBe(LINK);
    expect(mail.activationLink).not.toContain('/auth/v1/verify');
  });

  it('sends the guide-added mail when the guide is already activated', async () => {
    mocks.issueActivationLinkForAuthUser.mockResolvedValue({ kind: 'already_activated' });

    const message = await sendGuideEmail(INPUT);

    expect(message).toBe('Begeleider toegevoegd en geïnformeerd per e-mail.');
    expect(mocks.sendBrandedGuideActivationEmail).not.toHaveBeenCalled();
    expect(mocks.sendBrandedGuideAddedEmail).toHaveBeenCalledTimes(1);
  });

  it('reports a failed token issue instead of sending a mail without a link', async () => {
    mocks.issueActivationLinkForAuthUser.mockRejectedValue(new Error('rpc failed'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const message = await sendGuideEmail(INPUT);

    expect(message).toBe('Begeleider aangemaakt, maar activatiemail kon niet verstuurd worden.');
    expect(mocks.sendBrandedGuideActivationEmail).not.toHaveBeenCalled();
    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
  });

  it('does not issue a token for an existing guide that signed in before', async () => {
    await sendGuideEmail({ ...INPUT, shouldSendActivation: false });

    expect(mocks.issueActivationLinkForAuthUser).not.toHaveBeenCalled();
    expect(mocks.sendBrandedGuideAddedEmail).toHaveBeenCalledTimes(1);
  });
});
