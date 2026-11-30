import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sendOrganizerActivation } from '@/lib/services/auth/organizer-activation-service';

const mocks = vi.hoisted(() => ({
  issueActivationLink: vi.fn(),
  sendBrandedActivationEmail: vi.fn(),
  usersRows: [] as { id: string }[],
}));

vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLink: mocks.issueActivationLink,
}));
vi.mock('@/lib/email', () => ({ sendBrandedActivationEmail: mocks.sendBrandedActivationEmail }));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          ilike: () => ({ limit: async () => ({ data: mocks.usersRows, error: null }) }),
        }),
      }),
    }),
  }),
}));

const LINK = 'https://app.rihlaah.com/activeren?token=abc';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.usersRows = [{ id: 'user-9' }];
  mocks.sendBrandedActivationEmail.mockResolvedValue({ success: true });
});

describe('sendOrganizerActivation (card #618)', () => {
  it('mails an /activeren token link for the organizer row of the organization', async () => {
    mocks.issueActivationLink.mockResolvedValue({ kind: 'issued', link: LINK, expiresAt: 'x' });

    expect(await sendOrganizerActivation('org@example.com', 'Sara', 'org-1')).toEqual({
      success: true,
    });
    expect(mocks.issueActivationLink).toHaveBeenCalledWith('user-9');
    expect(mocks.sendBrandedActivationEmail.mock.calls[0][0].activationLink).toBe(LINK);
  });

  it('sends nothing to an organizer who already signed in', async () => {
    mocks.issueActivationLink.mockResolvedValue({ kind: 'already_activated' });

    const result = await sendOrganizerActivation('org@example.com', 'Sara', 'org-1');

    expect(result.success).toBe(false);
    expect(mocks.sendBrandedActivationEmail).not.toHaveBeenCalled();
  });

  it('sends nothing when the e-mail has no users row in the organization', async () => {
    mocks.usersRows = [];

    const result = await sendOrganizerActivation('other@example.com', 'Sara', 'org-1');

    expect(result.success).toBe(false);
    expect(mocks.issueActivationLink).not.toHaveBeenCalled();
  });
});
