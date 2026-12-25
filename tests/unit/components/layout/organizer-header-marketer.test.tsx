import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import OrganizerHeader from '@/components/layout/OrganizerHeader';

import { intlWrapper } from '../../../stubs/intl-wrapper';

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
  usePathname: () => '/dashboard/organisator/boekingen/analytics',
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

vi.mock('@/lib/admin-org-session/client', () => ({ endAdminGrant: vi.fn() }));

vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => 'org-1',
  setCurrentOrganizationId: vi.fn(),
  clearCurrentOrganizationId: vi.fn(),
}));

let storedRole: string | null = null;
vi.mock('@/lib/storage/role-storage', () => ({
  setCurrentRole: vi.fn(),
  getCurrentRole: () => storedRole,
}));

const ORGANIZER_LINKS = ['Dashboard', 'Reizen', 'Mijn organisatie', 'Feedback'];

beforeEach(() => {
  storedRole = null;
  getUserMock.mockReset().mockResolvedValue({ data: { user: { id: 'auth-1' } } });
  signOutMock.mockReset().mockResolvedValue({ error: null });
  getUserOrganizationsMock.mockReset().mockResolvedValue([]);
  getUserDataMock.mockReset();
  router.push.mockClear();
  router.replace.mockClear();
});

async function renderHeader() {
  const view = render(<OrganizerHeader currentPage="boekingen-analytics" />, { wrapper });
  await waitFor(() => expect(getUserDataMock).toHaveBeenCalled());
  return view;
}

function navigation() {
  return within(screen.getByRole('navigation'));
}

async function openUserMenu() {
  await userEvent.click(screen.getByRole('button', { name: 'Gebruikersmenu' }));
}

// Card #186: a marketer sees only the analytics page and the logout.
describe('OrganizerHeader for a marketer', () => {
  it('shows only the Analytics link', async () => {
    getUserDataMock.mockResolvedValue({ role: ['marketer'] });

    await renderHeader();

    await waitFor(() =>
      expect(navigation().getByRole('link', { name: 'Analytics' })).toHaveAttribute(
        'href',
        '/dashboard/organisator/boekingen/analytics',
      ),
    );
    expect(navigation().getAllByRole('link')).toHaveLength(1);
    expect(navigation().queryByRole('button')).not.toBeInTheDocument();
  });

  it('offers only Uitloggen in the user menu, also with several organizations', async () => {
    getUserOrganizationsMock.mockResolvedValue([
      { organization_id: 'org-1', role: ['marketer'] },
      { organization_id: 'org-2', role: ['marketer'] },
    ]);
    getUserDataMock.mockResolvedValue({ role: ['marketer'] });

    await renderHeader();
    await waitFor(() => expect(navigation().getAllByRole('link')).toHaveLength(1));
    await openUserMenu();

    expect(screen.getByRole('button', { name: 'Uitloggen' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Organisatie wisselen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rol wisselen' })).not.toBeInTheDocument();
  });

  it('never shows organizer links while the users row is still loading', async () => {
    storedRole = 'marketer';
    getUserDataMock.mockReturnValue(new Promise(() => {}));

    render(<OrganizerHeader currentPage="boekingen-analytics" />, { wrapper });

    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Analytics' })).toBeInTheDocument(),
    );
    ORGANIZER_LINKS.forEach((name) => {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    });
  });

  it('sends the logo to the analytics page', async () => {
    getUserDataMock.mockResolvedValue({ role: ['marketer'] });

    await renderHeader();
    await waitFor(() => expect(navigation().getAllByRole('link')).toHaveLength(1));
    await userEvent.click(screen.getByRole('button', { name: /Rihlaah/i }));

    expect(router.push).toHaveBeenCalledWith('/dashboard/organisator/boekingen/analytics');
  });
});

describe('OrganizerHeader for an organizer', () => {
  it('keeps the full navigation', async () => {
    storedRole = 'organizer';
    getUserDataMock.mockResolvedValue({ role: ['organizer'] });

    await renderHeader();

    ORGANIZER_LINKS.forEach((name) => {
      expect(navigation().getByRole('link', { name })).toBeInTheDocument();
    });
  });
});

// Card #817: a row of the app organizer role never yields organizer navigation.
describe('OrganizerHeader on an app organizer row', () => {
  it('shows no organizer links and offers no role switch', async () => {
    getUserDataMock.mockResolvedValue({ role: ['app_organizer'] });

    await renderHeader();
    await openUserMenu();

    ORGANIZER_LINKS.forEach((name) => {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Rol wisselen' })).not.toBeInTheDocument();
  });
});
