import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import HajjRegistrationDetailPage from '@/components/hajj/dashboard/HajjRegistrationDetailPage';

import { detailPerson, registrationDetail } from '../../../stubs/hajj-detail';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  const Intl = await intlWrapper('nl');
  wrapper = ({ children }) => (
    <QueryClientProvider client={new QueryClient()}>
      <Intl>{children}</Intl>
    </QueryClientProvider>
  );
});

// Card #683/#770: one registration: facts, the editable details and the documents behind the secure
// document flow.

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  viewDocument: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/hooks/queries/useHajjPackages', () => ({ useHajjPackages: () => ({}) }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useHajjDashboard', () => ({
  useHajjRegistration: (id: string) => mocks.query(id),
}));
vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  uploadHajjRegistrationDocument: vi.fn(),
  sendHajjRequest: vi.fn(),
  fetchHajjDashboard: vi.fn(),
}));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  viewDocument: (params: unknown) => mocks.viewDocument(params),
  SecureDocumentError: class extends Error {},
}));

const DETAIL = registrationDetail({ companionCount: 2 });

function loaded(data: HajjRegistrationDetail) {
  mocks.query.mockReturnValue({ data, isPending: false, error: null });
}

const ORIGINAL_TZ = process.env.TZ;

beforeEach(() => {
  vi.clearAllMocks();
  // The registration moment shows in the viewer's zone (card #681).
  process.env.TZ = 'Europe/Amsterdam';
  loaded(DETAIL);
});

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('HajjRegistrationDetailPage', () => {
  it('offers the status actions and the editable details', () => {
    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });

    expect(screen.getByRole('button', { name: 'Meer acties' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wijzigingen opslaan' })).toBeInTheDocument();
  });

  it('shows the registration', () => {
    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });

    expect(mocks.query).toHaveBeenCalledWith('reg-1');
    expect(screen.getByRole('heading', { name: 'HAJ-2027-05-0001' })).toBeInTheDocument();
    expect(screen.getAllByText('Hadj mei 2027').length).toBeGreaterThan(0);
    expect(screen.getByText('01-12-2026 11:30')).toBeInTheDocument();
    expect(screen.queryByText('01-12-2026 11:29')).not.toBeInTheDocument();
    expect(screen.queryByText('Akkoord gegeven op')).not.toBeInTheDocument();
    expect(screen.getByText('Aantal medereizigers').nextSibling).toHaveTextContent('2');
  });

  it('links back to the list of the same season', () => {
    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });

    expect(screen.getByRole('link', { name: 'Terug naar aanmeldingen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027',
    );
  });

  it('offers viewing and downloading for both documents', () => {
    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });

    expect(screen.getByRole('button', { name: 'Bekijken pasfoto' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Downloaden pasfoto' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bekijken paspoortkopie' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Downloaden paspoortkopie' })).toBeInTheDocument();
  });

  it('opens the passport copy of the registration through the secure flow', async () => {
    mocks.viewDocument.mockResolvedValue({ blob: new Blob(['x']), filename: 'x.jpg' });
    vi.stubGlobal(
      'open',
      vi.fn(() => ({})),
    );
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() });
    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });

    await userEvent.click(screen.getByRole('button', { name: 'Bekijken paspoortkopie' }));

    expect(mocks.viewDocument).toHaveBeenCalledWith({
      source: 'hajj_registrations',
      documentId: 'reg-1',
      documentKind: 'passport',
      personId: undefined,
      password: undefined,
    });
    vi.unstubAllGlobals();
  });

  it('offers to add a missing file instead of opening it', () => {
    loaded(
      registrationDetail({
        persons: [detailPerson({ hasPhoto: false })],
        hasNusukConfirmation: true,
      }),
    );

    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });

    expect(screen.queryByRole('button', { name: 'Bekijken pasfoto' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Document toevoegen pasfoto' })).toBeInTheDocument();
  });

  it('renders the normal not-found for a registration the caller may not see', () => {
    mocks.query.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new HajjDashboardHttpError(404),
    });

    expect(() =>
      render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper }),
    ).toThrow('NEXT_NOT_FOUND');
  });

  it('shows loading and error states', () => {
    mocks.query.mockReturnValue({ data: undefined, isPending: true, error: null });
    const { unmount } = render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });
    expect(screen.getByRole('status', { name: 'Laden' })).toBeInTheDocument();
    unmount();

    mocks.query.mockReturnValue({ data: undefined, isPending: false, error: new Error('x') });
    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
