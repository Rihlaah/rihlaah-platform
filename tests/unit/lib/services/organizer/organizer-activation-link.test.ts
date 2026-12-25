import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isOrganizerOfOrganization,
  sendOrganizerActivation,
} from '@/lib/services/auth/organizer-activation-service';

const mocks = vi.hoisted(() => ({
  issueActivationLink: vi.fn(),
  sendBrandedActivationEmail: vi.fn(),
  usersRows: [] as { id: string; role: string[] }[],
  ilikePatterns: [] as unknown[],
  loginAppFilters: [] as unknown[],
}));

vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLink: mocks.issueActivationLink,
}));
vi.mock('@/lib/email', () => ({ sendBrandedActivationEmail: mocks.sendBrandedActivationEmail }));
vi.mock('@/lib/supabase/admin', () => {
  // The rows of one address in one company; the role filter is applied for real.
  const query = (rows: { id: string; role: string[] }[]) => ({
    select: () => query(rows),
    eq: () => query(rows),
    ilike: (_column: string, pattern: unknown) => {
      mocks.ilikePatterns.push(pattern);
      return query(rows);
    },
    is: (column: string, value: unknown) => {
      mocks.loginAppFilters.push([column, value]);
      return query(rows);
    },
    contains: (_column: string, roles: string[]) =>
      query(rows.filter((row) => roles.every((role) => row.role.includes(role)))),
    limit: async () => ({ data: rows, error: null }),
  });
  return { getSupabaseAdmin: () => ({ from: () => query(mocks.usersRows) }) };
});

const LINK = 'https://app.rihlaah.com/activeren?token=abc';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.usersRows = [{ id: 'user-9', role: ['organizer'] }];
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

describe('organizer re-invite of an address without the organizer role (card #819)', () => {
  it.each(['pilgrim', 'guide', 'app_organizer', 'marketer'])(
    'leaves a %s row to its own re-invite path',
    async (role) => {
      mocks.usersRows = [{ id: 'user-5', role: [role] }];

      expect(await isOrganizerOfOrganization('p@example.com', 'org-1')).toBe(false);
      expect((await sendOrganizerActivation('p@example.com', 'Sara', 'org-1')).success).toBe(false);
      expect(mocks.issueActivationLink).not.toHaveBeenCalled();
      expect(mocks.sendBrandedActivationEmail).not.toHaveBeenCalled();
    },
  );

  it('invites the organizer row when the address has another row too', async () => {
    mocks.usersRows = [
      { id: 'user-5', role: ['pilgrim'] },
      { id: 'user-9', role: ['organizer'] },
    ];
    mocks.issueActivationLink.mockResolvedValue({ kind: 'issued', link: LINK, expiresAt: 'x' });

    expect(await isOrganizerOfOrganization('org@example.com', 'org-1')).toBe(true);
    await sendOrganizerActivation('org@example.com', 'Sara', 'org-1');

    expect(mocks.issueActivationLink).toHaveBeenCalledWith('user-9');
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
