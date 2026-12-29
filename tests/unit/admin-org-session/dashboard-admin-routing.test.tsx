import { render, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import DashboardPage from '@/app/dashboard/page';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// The page renders Logo, which loads a Google font via next/font/google --
// that loader has no jsdom equivalent, so it's stubbed (see ForgotPasswordPage.test.tsx).
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

const { router } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

let usersTableRows: { role: string | string[]; login_app_id: string | null }[] = [];
const getUserMock = vi.fn();
const onAuthStateChangeMock = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getUser: (...args: unknown[]) => getUserMock(...args),
      onAuthStateChange: (...args: unknown[]) => {
        onAuthStateChangeMock(...args);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      signOut: vi.fn(),
    },
    from: (table: string) => {
      if (table !== 'users') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return { select: () => ({ eq: async () => ({ data: usersTableRows }) }) };
    },
  },
}));

const getUserOrganizationsMock = vi.fn();
vi.mock('@/lib/database', () => ({
  userService: {
    getUserOrganizations: (...args: unknown[]) => getUserOrganizationsMock(...args),
    getUserByAuthIdAndOrganization: vi.fn(),
    getById: vi.fn(),
  },
}));

const fetchAdminGrantMock = vi.fn();
vi.mock('@/lib/admin-org-session/client', () => ({
  fetchAdminGrant: (...args: unknown[]) => fetchAdminGrantMock(...args),
}));

const setCurrentOrganizationIdMock = vi.fn();
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => null,
  setCurrentOrganizationId: (...args: unknown[]) => setCurrentOrganizationIdMock(...args),
}));

const setCurrentRoleMock = vi.fn();
vi.mock('@/lib/storage/role-storage', () => ({
  getCurrentRole: () => null,
  setCurrentRole: (...args: unknown[]) => setCurrentRoleMock(...args),
}));

beforeEach(() => {
  usersTableRows = [];
  getUserMock.mockReset().mockResolvedValue({ data: { user: { id: 'auth-admin' } } });
  getUserOrganizationsMock.mockReset();
  fetchAdminGrantMock.mockReset();
  setCurrentOrganizationIdMock.mockReset();
  setCurrentRoleMock.mockReset();
  router.push.mockClear();
  router.replace.mockClear();
});

describe('DashboardPage admin routing (card #281)', () => {
  it('routes a grant-less admin to the org picker without checking organizations', async () => {
    usersTableRows = [{ role: ['admin'], login_app_id: null }];
    fetchAdminGrantMock.mockResolvedValue(null);

    render(<DashboardPage />, { wrapper });

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/select-organization'));
    expect(getUserOrganizationsMock).not.toHaveBeenCalled();
  });

  it('persists the grant org/role and routes a granted admin straight to the organizer dashboard', async () => {
    usersTableRows = [{ role: ['admin'], login_app_id: null }];
    fetchAdminGrantMock.mockResolvedValue({
      sessionId: 'session-1',
      organizationId: 'org-1',
      companyName: 'Umrah Travel',
      expiresAt: '2026-10-01T01:00:00Z',
    });

    render(<DashboardPage />, { wrapper });

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/dashboard/organisator'));
    expect(setCurrentOrganizationIdMock).toHaveBeenCalledWith('org-1');
    expect(setCurrentRoleMock).toHaveBeenCalledWith('organizer');
  });
});

// Card #817: the login of a company's own app has no role on the platform.
describe('DashboardPage for the login of a company app', () => {
  it('never treats it as an admin', async () => {
    usersTableRows = [{ role: ['admin'], login_app_id: 'demotravel' }];
    getUserOrganizationsMock.mockResolvedValue([]);

    render(<DashboardPage />, { wrapper });

    await waitFor(() => expect(getUserOrganizationsMock).toHaveBeenCalled());
    expect(fetchAdminGrantMock).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalledWith('/select-organization');
  });
});
