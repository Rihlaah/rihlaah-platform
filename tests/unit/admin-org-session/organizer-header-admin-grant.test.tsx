import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import OrganizerHeader from '@/components/layout/OrganizerHeader';

import { intlWrapper } from '../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// OrganizerHeader renders Logo, which loads a Google font via
// next/font/google -- that loader has no jsdom equivalent, so it's stubbed
// (see ForgotPasswordPage.test.tsx).
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

const { router } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/dashboard/organisator',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

const getUserMock = vi.fn();
const signOutMock = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getUser: (...args: unknown[]) => getUserMock(...args),
      signOut: (...args: unknown[]) => signOutMock(...args),
    },
  },
}));

const getUserOrganizationsMock = vi.fn();
vi.mock('@/lib/database', () => ({
  userService: { getUserOrganizations: (...args: unknown[]) => getUserOrganizationsMock(...args) },
}));

const getUserDataMock = vi.fn();
vi.mock('@/lib/auth-utils', () => ({
  getUserData: (...args: unknown[]) => getUserDataMock(...args),
}));

const endAdminGrantMock = vi.fn();
vi.mock('@/lib/admin-org-session/client', () => ({
  endAdminGrant: (...args: unknown[]) => endAdminGrantMock(...args),
}));

const clearCurrentOrganizationIdMock = vi.fn();
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => 'org-1',
  setCurrentOrganizationId: vi.fn(),
  clearCurrentOrganizationId: (...args: unknown[]) => clearCurrentOrganizationIdMock(...args),
}));

vi.mock('@/lib/storage/role-storage', () => ({
  setCurrentRole: vi.fn(),
  getCurrentRole: () => null,
}));

function mockLocationAssign() {
  const assign = vi.fn();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, assign },
  });
  return assign;
}

const ADMIN_GRANT = {
  sessionId: 'session-1',
  organizationId: 'org-1',
  companyName: 'Umrah Travel',
  expiresAt: '2026-10-01T01:00:00Z',
};

beforeEach(() => {
  getUserMock.mockReset().mockResolvedValue({ data: { user: { id: 'auth-admin' } } });
  signOutMock.mockReset().mockResolvedValue({ error: null });
  getUserOrganizationsMock.mockReset().mockResolvedValue([]);
  getUserDataMock.mockReset();
  endAdminGrantMock.mockReset().mockResolvedValue(1);
  clearCurrentOrganizationIdMock.mockReset();
  router.push.mockClear();
  router.replace.mockClear();
});

async function openUserMenu() {
  const { container } = render(<OrganizerHeader />, { wrapper });
  await waitFor(() => expect(getUserDataMock).toHaveBeenCalled());
  const toggle = container.querySelector('button.bg-yellow-400') as HTMLElement;
  await userEvent.click(toggle);
  return container;
}

describe('OrganizerHeader admin grant (card #281)', () => {
  it('shows the admin grant badge and always offers "Organisatie wisselen"', async () => {
    getUserDataMock.mockResolvedValue({ role: ['organizer'], admin_grant: ADMIN_GRANT });

    await openUserMenu();

    expect(screen.getByText(/Rihlaah-beheerder/)).toHaveTextContent('Umrah Travel');
    expect(screen.getByRole('button', { name: 'Organisatie wisselen' })).toBeInTheDocument();
  });

  it('does not offer "Organisatie wisselen" for a plain single-org organizer', async () => {
    getUserDataMock.mockResolvedValue({ role: ['organizer'] });

    await openUserMenu();

    expect(screen.queryByText(/Rihlaah-beheerder/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Organisatie wisselen' })).not.toBeInTheDocument();
  });

  it('switching organizations as an admin ends the grant and navigates to the picker', async () => {
    getUserDataMock.mockResolvedValue({ role: ['organizer'], admin_grant: ADMIN_GRANT });
    const assign = mockLocationAssign();

    await openUserMenu();
    await userEvent.click(screen.getByRole('button', { name: 'Organisatie wisselen' }));

    await waitFor(() => expect(endAdminGrantMock).toHaveBeenCalled());
    expect(clearCurrentOrganizationIdMock).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith('/select-organization');
  });

  it('the banner "Act-as beëindigen" button ends the grant and navigates to the picker', async () => {
    getUserDataMock.mockResolvedValue({ role: ['organizer'], admin_grant: ADMIN_GRANT });
    const assign = mockLocationAssign();

    render(<OrganizerHeader />, { wrapper });
    await waitFor(() => expect(getUserDataMock).toHaveBeenCalled());
    await userEvent.click(await screen.findByRole('button', { name: 'Act-as beëindigen' }));

    await waitFor(() => expect(endAdminGrantMock).toHaveBeenCalled());
    expect(clearCurrentOrganizationIdMock).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith('/select-organization');
  });

  it('shows no "Act-as beëindigen" button without an admin grant', async () => {
    getUserDataMock.mockResolvedValue({ role: ['organizer'] });

    await openUserMenu();

    expect(screen.queryByRole('button', { name: 'Act-as beëindigen' })).not.toBeInTheDocument();
  });

  it('signing out with an admin grant ends the grant, clears the org id, then signs out', async () => {
    getUserDataMock.mockResolvedValue({ role: ['organizer'], admin_grant: ADMIN_GRANT });

    await openUserMenu();
    await userEvent.click(screen.getByRole('button', { name: 'Uitloggen' }));

    await waitFor(() => expect(signOutMock).toHaveBeenCalled());
    expect(endAdminGrantMock).toHaveBeenCalled();
    expect(clearCurrentOrganizationIdMock).toHaveBeenCalled();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
  });

  it('signing out without an admin grant still clears the stored organization id', async () => {
    getUserDataMock.mockResolvedValue({ role: ['organizer'] });

    await openUserMenu();
    await userEvent.click(screen.getByRole('button', { name: 'Uitloggen' }));

    await waitFor(() => expect(signOutMock).toHaveBeenCalled());
    expect(endAdminGrantMock).not.toHaveBeenCalled();
    expect(clearCurrentOrganizationIdMock).toHaveBeenCalled();
  });
});
