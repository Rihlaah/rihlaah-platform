import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import HajjRegistrationDetailPage from '@/components/hajj/dashboard/HajjRegistrationDetailPage';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #683: one registration: facts, and the two documents of the main booker behind the secure
// document flow.

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  viewDocument: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useHajjDashboard', () => ({
  useHajjRegistration: (id: string) => mocks.query(id),
}));
vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  uploadHajjRegistrationDocument: vi.fn(),
}));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  viewDocument: (params: unknown) => mocks.viewDocument(params),
  SecureDocumentError: class extends Error {},
}));

const DETAIL: HajjRegistrationDetail = {
  id: 'reg-1',
  registrationNumber: 'HAJ-2027-05-0001',
  season: { id: 's2', slug: 'hadj-mei-2027', name: 'Hadj mei 2027' },
  createdAt: '2026-12-01T10:30:00Z',
  consentAt: '2026-12-01T10:29:00Z',
  companionCount: 2,
  contact: { firstName: 'Contact', lastName: 'Persoon', email: 'c@example.com', phone: '061' },
  customAnswers: [],
  mainBooker: {
    firstName: 'Aisha',
    lastName: 'Jansen',
    gender: 'female',
    email: 'aisha@example.com',
    phone: '0612345678',
    passportNumber: 'NX1234567',
    hasPhoto: true,
    hasPassportCopy: true,
    documents: { photo: 'present', passport: 'present' },
  },
};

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
  it('shows the registration and the main booker', () => {
    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });

    expect(mocks.query).toHaveBeenCalledWith('reg-1');
    expect(screen.getByRole('heading', { name: 'HAJ-2027-05-0001' })).toBeInTheDocument();
    expect(screen.getAllByText('Hadj mei 2027').length).toBeGreaterThan(0);
    expect(screen.getByText('01-12-2026 11:30')).toBeInTheDocument();
    expect(screen.queryByText('01-12-2026 11:29')).not.toBeInTheDocument();
    expect(screen.queryByText('Akkoord gegeven op')).not.toBeInTheDocument();
    for (const text of [
      'Aisha',
      'Jansen',
      'Vrouw',
      'aisha@example.com',
      '0612345678',
      'NX1234567',
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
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
      password: undefined,
    });
    vi.unstubAllGlobals();
  });

  it('says a missing file was not supplied and offers to add it instead of opening it', () => {
    loaded({
      ...DETAIL,
      mainBooker: {
        ...DETAIL.mainBooker!,
        hasPhoto: false,
        documents: { photo: 'addable', passport: 'present' },
      },
    });

    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });

    expect(screen.getByText('Niet aangeleverd')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bekijken pasfoto' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Document toevoegen pasfoto' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bekijken paspoortkopie' })).toBeInTheDocument();
  });

  it('falls back to the contact details without a main booker', () => {
    loaded({ ...DETAIL, mainBooker: null });

    render(<HajjRegistrationDetailPage registrationId="reg-1" />, { wrapper });

    expect(screen.getByText('c@example.com')).toBeInTheDocument();
    expect(screen.getAllByText('Niet aangeleverd')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Document toevoegen/ })).not.toBeInTheDocument();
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
