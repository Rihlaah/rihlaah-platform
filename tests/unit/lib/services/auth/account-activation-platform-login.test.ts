import { beforeEach, describe, expect, it, vi } from 'vitest';

import { issueActivationLink } from '@/lib/services/auth/account-activation-service';

// Card #819 (sender rule): the issued link says whether the login is a platform login, so the
// caller mails it from Rihlaah.

const repository = vi.hoisted(() => ({
  findActivationSubjectById: vi.fn(),
  findActivationSubjectByAuthUser: vi.fn(),
  hasAuthUserSignedIn: vi.fn(),
  hasUsedActivationToken: vi.fn(),
  storeActivationTokenHash: vi.fn(),
}));
const rows = vi.hoisted(() => ({
  result: { data: [] as unknown[], error: null as { code: string } | null },
  filters: [] as unknown[][],
}));

vi.mock('@/lib/repositories/account-activation-repository', () => repository);
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        in: (...args: unknown[]) => {
          rows.filters.push(args);
          return {
            is: async (...more: unknown[]) => {
              rows.filters.push(more);
              return rows.result;
            },
          };
        },
      }),
    }),
  }),
}));

const SUBJECT = {
  id: 'user-1',
  auth_user_id: 'auth-1',
  organization_id: 'org-1',
  last_login: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  rows.result = { data: [], error: null };
  rows.filters = [];
  repository.findActivationSubjectById.mockResolvedValue(SUBJECT);
  repository.hasAuthUserSignedIn.mockResolvedValue(false);
  repository.hasUsedActivationToken.mockResolvedValue(false);
  repository.storeActivationTokenHash.mockResolvedValue({ expiresAt: '2027-01-08T00:00:00Z' });
});

describe('platform login', () => {
  it.each(['organizer', 'marketer', 'admin'])(
    'is a Rihlaah login with the %s role',
    async (role) => {
      rows.result = { data: [{ auth_user_id: 'auth-1', role: ['pilgrim', role] }], error: null };

      expect(await issueActivationLink('user-1')).toMatchObject({ platformLogin: true });
      expect(rows.filters).toEqual([
        ['auth_user_id', ['auth-1']],
        ['login_app_id', null],
      ]);
    },
  );

  it('is not a login of pilgrims, begeleiders or mobile organizers only', async () => {
    rows.result = {
      data: [{ auth_user_id: 'auth-1', role: ['pilgrim', 'guide', 'app_organizer'] }],
      error: null,
    };

    expect(await issueActivationLink('user-1')).not.toHaveProperty('platformLogin');
  });

  // The backend's rule: the active rows decide; without an active row all rows count.
  it('does not count an organizer row that is no longer active', async () => {
    rows.result = {
      data: [
        { auth_user_id: 'auth-1', role: ['organizer'], status: 'inactive' },
        { auth_user_id: 'auth-1', role: ['pilgrim'], status: 'active' },
      ],
      error: null,
    };

    expect(await issueActivationLink('user-1')).not.toHaveProperty('platformLogin');
  });

  it('counts the organizer row of a login without any active row', async () => {
    rows.result = {
      data: [
        { auth_user_id: 'auth-1', role: ['organizer'], status: 'invited' },
        { auth_user_id: 'auth-1', role: ['pilgrim'], status: 'invited' },
      ],
      error: null,
    };

    expect(await issueActivationLink('user-1')).toMatchObject({ platformLogin: true });
  });

  it('issues no link when the roles cannot be read', async () => {
    rows.result = { data: [], error: { code: 'XX000' } };

    await expect(issueActivationLink('user-1')).rejects.toThrow('platform login lookup failed');
    expect(repository.storeActivationTokenHash).not.toHaveBeenCalled();
  });
});
