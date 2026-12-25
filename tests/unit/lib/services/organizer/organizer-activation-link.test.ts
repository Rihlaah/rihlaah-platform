import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isOrganizerOfOrganization,
  sendOrganizerActivation,
} from '@/lib/services/auth/organizer-activation-service';

const mocks = vi.hoisted(() => ({
  issueActivationLink: vi.fn(),
  sendBrandedActivationEmail: vi.fn(),
  usersRows: [] as { id: string }[],
  ilikePatterns: [] as unknown[],
  loginAppFilters: [] as unknown[],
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
          ilike: (_column: string, pattern: unknown) => {
            mocks.ilikePatterns.push(pattern);
            return {
              is: (column: string, value: unknown) => {
                mocks.loginAppFilters.push([column, value]);
                return { limit: async () => ({ data: mocks.usersRows, error: null }) };
              },
            };
          },
        }),
      }),
    }),
  }),
}));

const LINK = 'https://app.rihlaah.com/activeren?token=abc';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.usersRows = [{ id: 'user-9' }];
  mocks.ilikePatterns = [];
  mocks.loginAppFilters = [];
  mocks.sendBrandedActivationEmail.mockResolvedValue({ success: true });
});

describe('sendOrganizerActivation (card #618)', () => {
  it('mails an /activeren token link for the organizer row of the organization', async () => {
    mocks.issueActivationLink.mockResolvedValue({ kind: 'issued', link: LINK, expiresAt: 'x' });

    expect(await sendOrganizerActivation('org@example.com', 'Sara', 'org-1')).toEqual({
      success: true,
    });
    expect(mocks.issueActivationLink).toHaveBeenCalledWith('user-9');
    expect(mocks.sendBrandedActivationEmail.mock.calls[0][0]).toMatchObject({
      activationLink: LINK,
      // Card #819: never from the company's own sender.
      platformLogin: true,
    });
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

describe('organizer e-mail lookups (card #587, F5)', () => {
  it('escapes ilike wildcards so _ and % match only themselves', async () => {
    mocks.issueActivationLink.mockResolvedValue({ kind: 'already_activated' });

    await sendOrganizerActivation(' a_b%c@example.com ', 'Sara', 'org-1');
    await isOrganizerOfOrganization('a_b%c@example.com', 'org-1');

    expect(mocks.ilikePatterns).toEqual(['a\\_b\\%c@example.com', 'a\\_b\\%c@example.com']);
    // Card #817: never the row of the same address on a company's own app.
    expect(mocks.loginAppFilters).toEqual([
      ['login_app_id', null],
      ['login_app_id', null],
    ]);
  });
});
