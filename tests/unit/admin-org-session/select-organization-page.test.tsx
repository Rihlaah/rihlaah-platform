import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SelectOrganizationPage from '@/app/(auth)/select-organization/page';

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
  usePathname: () => '/select-organization',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

const fetchAdminGrantMock = vi.fn();
const fetchAdminPickerOrganizationsMock = vi.fn();
const startAdminGrantMock = vi.fn();
const endAdminGrantMock = vi.fn();

vi.mock('@/lib/admin-org-session/client', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    fetchAdminGrant: (...args: unknown[]) => fetchAdminGrantMock(...args),
    fetchAdminPickerOrganizations: (...args: unknown[]) =>
      fetchAdminPickerOrganizationsMock(...args),
    startAdminGrant: (...args: unknown[]) => startAdminGrantMock(...args),
    endAdminGrant: (...args: unknown[]) => endAdminGrantMock(...args),
  };
});

const setCurrentOrganizationIdMock = vi.fn();
vi.mock('@/lib/storage/organization-storage', () => ({
  setCurrentOrganizationId: (...args: unknown[]) => setCurrentOrganizationIdMock(...args),
}));

const setCurrentRoleMock = vi.fn();
vi.mock('@/lib/storage/role-storage', () => ({
  setCurrentRole: (...args: unknown[]) => setCurrentRoleMock(...args),
}));

const ORGANIZATIONS = [
  { id: 'org-1', companyName: 'Umrah Travel', status: 'active' },
  { id: 'org-2', companyName: 'Regressie Travello', status: 'pending' },
];

function mockLocationAssign() {
  const assign = vi.fn();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, assign },
  });
  return assign;
}

beforeEach(() => {
  router.push.mockClear();
  router.replace.mockClear();
  fetchAdminGrantMock.mockReset().mockResolvedValue(null);
  fetchAdminPickerOrganizationsMock.mockReset().mockResolvedValue(ORGANIZATIONS);
  startAdminGrantMock.mockReset();
  endAdminGrantMock.mockReset().mockResolvedValue(1);
  setCurrentOrganizationIdMock.mockReset();
  setCurrentRoleMock.mockReset();
});

describe('SelectOrganizationPage', () => {
  it('ends an existing grant before loading the picker list', async () => {
    fetchAdminGrantMock.mockResolvedValue({
      sessionId: 'session-1',
      organizationId: 'org-1',
      companyName: 'Umrah Travel',
      expiresAt: '2026-10-01T01:00:00Z',
    });

    render(<SelectOrganizationPage />);

    await waitFor(() => expect(screen.getByText('Umrah Travel')).toBeInTheDocument());
    expect(endAdminGrantMock).toHaveBeenCalled();
  });

  it('redirects a non-admin to /dashboard on a 403', async () => {
    const { AdminOrgSessionRequestError } = await import('@/lib/admin-org-session/client');
    fetchAdminPickerOrganizationsMock.mockRejectedValue(
      new AdminOrgSessionRequestError(403, 'Forbidden'),
    );

    render(<SelectOrganizationPage />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/dashboard'));
  });

  it('filters the organization list case-insensitively on company name', async () => {
    render(<SelectOrganizationPage />);
    await waitFor(() => expect(screen.getByText('Umrah Travel')).toBeInTheDocument());

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Zoek op organisatienaam'), 'regressie');

    expect(screen.queryByText('Umrah Travel')).not.toBeInTheDocument();
    expect(screen.getByText('Regressie Travello')).toBeInTheDocument();
  });

  it('starts the grant, persists the org/role, and does a full navigation on confirm', async () => {
    const assign = mockLocationAssign();
    startAdminGrantMock.mockResolvedValue({
      sessionId: 'session-1',
      organizationId: 'org-1',
      companyName: 'Umrah Travel',
      expiresAt: '2026-10-01T01:00:00Z',
    });

    render(<SelectOrganizationPage />);
    await waitFor(() => expect(screen.getByText('Umrah Travel')).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByText('Umrah Travel'));
    await user.click(screen.getByRole('button', { name: 'Doorgaan' }));

    await waitFor(() => expect(startAdminGrantMock).toHaveBeenCalledWith('org-1'));
    expect(setCurrentOrganizationIdMock).toHaveBeenCalledWith('org-1');
    expect(setCurrentRoleMock).toHaveBeenCalledWith('organizer');
    expect(assign).toHaveBeenCalledWith('/dashboard/organisator');
  });

  it('shows a Dutch inline error when starting the grant is forbidden', async () => {
    const { AdminOrgSessionRequestError } = await import('@/lib/admin-org-session/client');
    startAdminGrantMock.mockRejectedValue(new AdminOrgSessionRequestError(403, 'Forbidden'));

    render(<SelectOrganizationPage />);
    await waitFor(() => expect(screen.getByText('Umrah Travel')).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByText('Umrah Travel'));
    await user.click(screen.getByRole('button', { name: 'Doorgaan' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Je hebt geen rechten om deze organisatie te beheren.',
      ),
    );
  });
});
