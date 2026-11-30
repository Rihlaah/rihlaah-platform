import { beforeEach, describe, expect, it, vi } from 'vitest';

import { checkUserRole, redirectToRoleDashboard } from '@/lib/auth/role-router';

const getUserMock = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { getUser: (...args: unknown[]) => getUserMock(...args) } },
}));

const getUserDataMock = vi.fn();
vi.mock('@/lib/auth/user-data', () => ({
  getUserData: (...args: unknown[]) => getUserDataMock(...args),
}));

// jsdom in this project's Vitest config does not expose window.sessionStorage,
// and role-storage.ts's getCurrentRole() has no try/catch around it — mock it
// at the module boundary rather than let it throw ReferenceError.
const getCurrentRoleMock = vi.fn();
vi.mock('@/lib/storage/role-storage', () => ({
  getCurrentRole: () => getCurrentRoleMock(),
}));

function makeRouter() {
  return { replace: vi.fn() };
}

beforeEach(() => {
  getUserMock.mockReset();
  getUserDataMock.mockReset();
  getCurrentRoleMock.mockReset().mockReturnValue(null);
});

describe('redirectToRoleDashboard', () => {
  it('sends a signed-out visitor to /login', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });
    const router = makeRouter();

    await redirectToRoleDashboard(router);

    expect(router.replace).toHaveBeenCalledWith('/login');
  });

  it('sends a signed-in user with no db record to /login', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
    getUserDataMock.mockResolvedValue(null);
    const router = makeRouter();

    await redirectToRoleDashboard(router);

    expect(router.replace).toHaveBeenCalledWith('/login');
  });

  // Card #281: admins pick an organization to act for; never /dashboard/admin.
  it.each([[['admin']], [['admin', 'organizer']]])(
    'sends %j to the organization picker',
    async (role) => {
      getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
      getUserDataMock.mockResolvedValue({ role });
      const router = makeRouter();

      await redirectToRoleDashboard(router);

      expect(router.replace).toHaveBeenCalledWith('/select-organization');
    },
  );

  it('routes an organizer to /dashboard/organisator', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
    getUserDataMock.mockResolvedValue({ role: ['organizer'] });
    const router = makeRouter();

    await redirectToRoleDashboard(router);

    expect(router.replace).toHaveBeenCalledWith('/dashboard/organisator');
  });

  it('honors a session-selected role over the first role in the array', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
    getUserDataMock.mockResolvedValue({ role: ['organizer', 'pilgrim'] });
    getCurrentRoleMock.mockReturnValue('pilgrim');
    const router = makeRouter();

    await redirectToRoleDashboard(router);

    expect(router.replace).toHaveBeenCalledWith('/dashboard/pilgrim');
  });

  it('filters out the web-blocked guide role before picking the primary role', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
    getUserDataMock.mockResolvedValue({ role: ['guide', 'organizer'] });
    const router = makeRouter();

    await redirectToRoleDashboard(router);

    // 'guide' is first in the array but has no web dashboard — the org role
    // is what should win, not '/login' (guide has no DASHBOARD_PATHS entry).
    expect(router.replace).toHaveBeenCalledWith('/dashboard/organisator');
  });

  it('sends a marketer to the booking analytics page (card #186)', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
    getUserDataMock.mockResolvedValue({ role: ['marketer'] });
    const router = makeRouter();

    await redirectToRoleDashboard(router);

    expect(router.replace).toHaveBeenCalledWith('/dashboard/organisator/boekingen/analytics');
  });

  it('sends the user to /login when an unexpected error is thrown', async () => {
    getUserMock.mockRejectedValue(new Error('network down'));
    const router = makeRouter();

    await redirectToRoleDashboard(router);

    expect(router.replace).toHaveBeenCalledWith('/login');
  });
});

describe('checkUserRole', () => {
  it('returns null when there is no signed-in user', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });

    expect(await checkUserRole('admin')).toBeNull();
  });

  it('returns the db user when they hold the required role', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
    const dbUser = { role: ['organizer'] };
    getUserDataMock.mockResolvedValue(dbUser);

    expect(await checkUserRole('organizer')).toBe(dbUser);
  });

  it('returns null when the db user lacks the required role', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
    getUserDataMock.mockResolvedValue({ role: ['pilgrim'] });

    expect(await checkUserRole('admin')).toBeNull();
  });

  it('returns null instead of throwing when the lookup errors', async () => {
    getUserMock.mockRejectedValue(new Error('network down'));

    expect(await checkUserRole('admin')).toBeNull();
  });
});
