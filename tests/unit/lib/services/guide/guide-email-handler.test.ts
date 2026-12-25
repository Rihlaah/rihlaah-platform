import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GUIDE_ADDED_MESSAGE, sendGuideEmail } from '@/lib/services/guide/guide-email-handler';

const mocks = vi.hoisted(() => ({
  issueActivationLinkForAuthUser: vi.fn(),
  sendBrandedGuideActivationEmail: vi.fn(),
  sendBrandedGuideAddedEmail: vi.fn(),
  sendAlert: vi.fn(),
  isPlatformLogin: vi.fn(),
  findAppOfLogin: vi.fn(),
}));

vi.mock('@/lib/repositories/login-app-repository', () => ({
  findAppOfLogin: mocks.findAppOfLogin,
}));

vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLinkForAuthUser: mocks.issueActivationLinkForAuthUser,
}));
vi.mock('@/lib/repositories/platform-login-repository', () => ({
  isPlatformLogin: mocks.isPlatformLogin,
  findPlatformLogins: vi.fn(async () => new Set()),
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

    expect(message).toBe(GUIDE_ADDED_MESSAGE);
    expect(mocks.issueActivationLinkForAuthUser).toHaveBeenCalledWith('auth-1', 'org-1');
    const mail = mocks.sendBrandedGuideActivationEmail.mock.calls[0][0];
    expect(mail.activationLink).toBe(LINK);
    expect(mail.activationLink).not.toContain('/auth/v1/verify');
  });

  it('sends the guide-added mail when the guide is already activated', async () => {
    mocks.issueActivationLinkForAuthUser.mockResolvedValue({ kind: 'already_activated' });

    const message = await sendGuideEmail(INPUT);

    expect(message).toBe(GUIDE_ADDED_MESSAGE);
    expect(mocks.sendBrandedGuideActivationEmail).not.toHaveBeenCalled();
    expect(mocks.sendBrandedGuideAddedEmail).toHaveBeenCalledTimes(1);
  });

  it('alerts on a failed token issue and still answers the neutral message', async () => {
    mocks.issueActivationLinkForAuthUser.mockRejectedValue(new Error('rpc failed'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const message = await sendGuideEmail(INPUT);

    expect(message).toBe(GUIDE_ADDED_MESSAGE);
    expect(mocks.sendBrandedGuideActivationEmail).not.toHaveBeenCalled();
    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
  });

  it('does not issue a token for an existing guide that signed in before', async () => {
    await sendGuideEmail({ ...INPUT, shouldSendActivation: false });

    expect(mocks.issueActivationLinkForAuthUser).not.toHaveBeenCalled();
    expect(mocks.sendBrandedGuideAddedEmail).toHaveBeenCalledTimes(1);
  });
});

describe('sendGuideEmail to a platform login (card #819)', () => {
  it('marks the activation mail, so it leaves from Rihlaah', async () => {
    mocks.issueActivationLinkForAuthUser.mockResolvedValue({
      kind: 'issued',
      link: LINK,
      platformLogin: true,
    });

    await sendGuideEmail(INPUT);

    expect(mocks.sendBrandedGuideActivationEmail.mock.calls[0][0].platformLogin).toBe(true);
  });

  it('marks the guide-added mail too', async () => {
    mocks.issueActivationLinkForAuthUser.mockResolvedValue({ kind: 'already_activated' });
    mocks.isPlatformLogin.mockResolvedValue(true);

    await sendGuideEmail(INPUT);

    expect(mocks.isPlatformLogin).toHaveBeenCalledWith('auth-1');
    expect(mocks.sendBrandedGuideAddedEmail.mock.calls[0][0].platformLogin).toBe(true);
  });

  it('sends nothing from a guessed sender when the roles cannot be read', async () => {
    mocks.issueActivationLinkForAuthUser.mockResolvedValue({ kind: 'already_activated' });
    mocks.isPlatformLogin.mockRejectedValue(new Error('down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(await sendGuideEmail(INPUT)).toBe(GUIDE_ADDED_MESSAGE);
    expect(mocks.sendBrandedGuideAddedEmail).not.toHaveBeenCalled();
    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
  });
});

describe('guide-added mail of an app login before the backend has account pages', () => {
  it('is mailed as before, without an app', async () => {
    mocks.findAppOfLogin.mockResolvedValue(null);

    await sendGuideEmail({ ...INPUT, shouldSendActivation: false, appId: 'demotravel' });

    const mail = mocks.sendBrandedGuideAddedEmail.mock.calls[0][0];
    expect(mail).not.toHaveProperty('app');
    expect(mail).not.toHaveProperty('platformLogin');
    expect(mocks.sendAlert).not.toHaveBeenCalled();
  });
});
