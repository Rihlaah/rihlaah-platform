import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import OrganizerHeader from '@/components/layout/OrganizerHeader';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #683: the Hadj entry shows only in the organiser navigation, and only when the current
// organisation has the module on. The marketer navigation never gets it.

vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn() } }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/dashboard/organisator',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } } }), signOut: vi.fn() },
  },
}));
vi.mock('@/lib/database', () => ({ userService: { getUserOrganizations: async () => [] } }));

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
vi.mock('@/lib/storage/role-storage', () => ({
  setCurrentRole: vi.fn(),
  getCurrentRole: () => null,
}));

const moduleFlag = vi.hoisted(() => ({
  enabled: false,
  readOnly: false,
  calls: [] as boolean[],
}));
vi.mock('@/hooks/useHajjModuleEnabled', () => ({
  useHajjModuleState: (shouldRead: boolean) => {
    moduleFlag.calls.push(shouldRead);
    if (!shouldRead) {
      return 'loading';
    }
    if (moduleFlag.readOnly) {
      return 'read-only';
    }
    return moduleFlag.enabled ? 'on' : 'off';
  },
}));

beforeEach(() => {
  moduleFlag.enabled = false;
  moduleFlag.readOnly = false;
  moduleFlag.calls = [];
  getUserDataMock.mockReset();
});

// The navigation element is replaced once the role is known, so it is looked up on every call.
function navigation() {
  return within(screen.getByRole('navigation'));
}

async function renderOrganizerNavigation() {
  getUserDataMock.mockResolvedValue({ role: ['organizer'] });
  render(<OrganizerHeader />, { wrapper });
  await waitFor(() => expect(navigation().getByRole('link', { name: 'Reizen' })).toBeVisible());
}

describe('OrganizerHeader Hadj entry', () => {
  it('opens a Hadj menu with Aanmeldingen, Potentials, Seizoenen and Analytics when the module is on', async () => {
    moduleFlag.enabled = true;

    await renderOrganizerNavigation();
    await userEvent.click(navigation().getByRole('button', { name: 'Hadj' }));

    expect(navigation().getByRole('link', { name: 'Aanmeldingen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj',
    );
    expect(navigation().getByRole('link', { name: 'Potentials' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/potentials',
    );
    expect(navigation().getByRole('link', { name: 'Seizoenen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/seizoenen',
    );
    expect(navigation().getByRole('link', { name: 'Analytics' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/analytics',
    );
    expect(navigation().getByRole('link', { name: 'Hadj-reizen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/reizen',
    );
  });

  // Card #766: with the module off, only the existing Hajj trips stay reachable.
  it('offers only Hadj-reizen when the Hajj section is read-only', async () => {
    moduleFlag.readOnly = true;

    await renderOrganizerNavigation();
    await userEvent.click(navigation().getByRole('button', { name: 'Hadj' }));

    expect(navigation().getByRole('link', { name: 'Hadj-reizen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/reizen',
    );
    expect(navigation().queryByRole('link', { name: 'Aanmeldingen' })).not.toBeInTheDocument();
    expect(navigation().queryByRole('link', { name: 'Potentials' })).not.toBeInTheDocument();
    expect(navigation().queryByRole('link', { name: 'Seizoenen' })).not.toBeInTheDocument();
  });

  it('shows no Hadj entry when the module is off', async () => {
    await renderOrganizerNavigation();

    expect(navigation().queryByRole('button', { name: 'Hadj' })).not.toBeInTheDocument();
  });

  it('never reads the flag, nor shows the entry, in the marketer navigation', async () => {
    moduleFlag.enabled = true;
    getUserDataMock.mockResolvedValue({ role: ['marketer'] });
    render(<OrganizerHeader />, { wrapper });

    await waitFor(() =>
      expect(navigation().getByRole('link', { name: 'Analytics' })).toBeVisible(),
    );

    expect(navigation().queryByRole('button', { name: 'Hadj' })).not.toBeInTheDocument();
    expect(moduleFlag.calls[moduleFlag.calls.length - 1]).toBe(false);
  });
});
