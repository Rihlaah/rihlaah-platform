import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sendActivationEmail } from '@/lib/services/pilgrim/pilgrim-account-service';

import type { EmailBranding } from '@/emails/EmailLayout';

const mocks = vi.hoisted(() => ({
  issueActivationLink: vi.fn(),
  sendBrandedActivationEmail: vi.fn(),
}));

vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLink: mocks.issueActivationLink,
}));
vi.mock('@/lib/email', () => ({ sendBrandedActivationEmail: mocks.sendBrandedActivationEmail }));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: vi.fn() }));

const INPUT = {
  userId: 'user-1',
  email: 'pelgrim@example.com',
  firstName: 'Amina',
  tripName: 'Umrah Mei',
  organizationId: 'org-1',
  branding: { companyName: 'Org' } as EmailBranding,
};
const LINK = 'https://app.rihlaah.com/activeren?token=abc';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('sendActivationEmail (card #618)', () => {
  it('mails the /activeren token link of the users row', async () => {
    mocks.issueActivationLink.mockResolvedValue({ kind: 'issued', link: LINK, expiresAt: 'x' });

    expect(await sendActivationEmail(INPUT)).toBe('sent');
    expect(mocks.issueActivationLink).toHaveBeenCalledWith('user-1');
    const mail = mocks.sendBrandedActivationEmail.mock.calls[0][0];
    expect(mail.activationLink).toBe(LINK);
    expect(mail.organizationId).toBe('org-1');
  });

  it('sends nothing to an account that is already activated', async () => {
    mocks.issueActivationLink.mockResolvedValue({ kind: 'already_activated' });

    expect(await sendActivationEmail(INPUT)).toBe('already_activated');
    expect(mocks.sendBrandedActivationEmail).not.toHaveBeenCalled();
  });

  it('sends nothing when no token could be issued', async () => {
    mocks.issueActivationLink.mockRejectedValue(new Error('rpc failed'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(await sendActivationEmail(INPUT)).toBe('no_link');
    expect(mocks.sendBrandedActivationEmail).not.toHaveBeenCalled();
  });
});
