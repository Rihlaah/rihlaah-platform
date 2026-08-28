import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import NewOrganizationPage from '@/app/dashboard/admin/organisaties/nieuw/page';

// Hoisted so the vi.mock factories below can close over them without hitting
// the temporal dead zone, and so router.push assertions target one stable
// instance instead of the fresh vi.fn() the global next/navigation mock
// (tests/setup.ts) mints on every render.
const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn() } }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/dashboard/admin/organisaties/nieuw',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

const getUserMock = vi.fn();
const onAuthStateChangeMock = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getUser: (...args: unknown[]) => getUserMock(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChangeMock(...args),
      signOut: vi.fn(),
    },
  },
}));

const mutateAsyncMock = vi.fn();
vi.mock('@/hooks/queries/useOrganizations', () => ({
  useCreateOrganizationWithOrganizers: () => ({
    mutateAsync: (...args: unknown[]) => mutateAsyncMock(...args),
  }),
}));

vi.mock('@/hooks/queries/useSubscriptions', () => ({
  usePlans: () => ({ data: [] }),
}));

const sendOrganizerActivationEmailMock = vi.fn();
vi.mock('@/lib/services/auth/send-organizer-activation-email', () => ({
  sendOrganizerActivationEmail: (...args: unknown[]) => sendOrganizerActivationEmailMock(...args),
}));

async function fillField(container: HTMLElement, selector: string, value: string) {
  const input = container.querySelector<HTMLInputElement>(selector);
  if (!input) {
    throw new Error(`Missing input for selector ${selector}`);
  }
  await userEvent.type(input, value);
}

async function fillOrganizationFields(
  container: HTMLElement,
  fields: { company_name?: string; email?: string; city?: string },
) {
  if (fields.company_name) {
    await fillField(container, 'input[name="company_name"]', fields.company_name);
  }
  if (fields.email) {
    await fillField(container, 'input[name="email"]', fields.email);
  }
  if (fields.city) {
    await fillField(container, 'input[name="city"]', fields.city);
  }
}

beforeEach(() => {
  getUserMock.mockReset().mockResolvedValue({ data: { user: { id: 'admin-1' } }, error: null });
  onAuthStateChangeMock
    .mockReset()
    .mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  mutateAsyncMock.mockReset();
  sendOrganizerActivationEmailMock.mockReset();
  router.push.mockClear();
});

describe('TC-ONBOARD-002: missing required fields', () => {
  it('shows the validation message and never calls the create mutation', async () => {
    const { container } = render(<NewOrganizationPage />);
    await screen.findByText('Organisatie toevoegen');

    // company_name is deliberately left blank.
    await fillOrganizationFields(container, { email: 'test@example.nl', city: 'Rotterdam' });
    await userEvent.click(screen.getByRole('button', { name: /^opslaan$/i }));

    expect(await screen.findByText('Vul alle verplichte velden in')).toBeInTheDocument();
    expect(mutateAsyncMock).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('TC-ONBOARD-001: activation emails use Promise.allSettled', () => {
  it('still redirects to the organizations list when the activation email fails', async () => {
    mutateAsyncMock.mockResolvedValue({ organizationId: 'org-1' });
    sendOrganizerActivationEmailMock.mockRejectedValue(new Error('Resend is down'));

    const { container } = render(<NewOrganizationPage />);
    await screen.findByText('Organisatie toevoegen');

    await fillOrganizationFields(container, {
      company_name: 'Test Reisbureau BV',
      email: 'info@testreisbureau.nl',
      city: 'Amsterdam',
    });

    await userEvent.click(screen.getByRole('button', { name: /toevoegen/i }));
    const row = screen.getByRole('table').querySelector('tbody tr')!;
    await userEvent.type(row.querySelector('input[placeholder="Voornaam"]')!, 'Ahmed');
    await userEvent.type(row.querySelector('input[placeholder="Achternaam"]')!, 'Al-Rashid');
    await userEvent.type(
      row.querySelector('input[placeholder="E-mail"]')!,
      'ahmed@testreisbureau.nl',
    );

    await userEvent.click(screen.getByRole('button', { name: /^opslaan$/i }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/dashboard/admin/organisaties'));
    expect(sendOrganizerActivationEmailMock).toHaveBeenCalledWith(
      'ahmed@testreisbureau.nl',
      'Ahmed',
    );
  });
});
