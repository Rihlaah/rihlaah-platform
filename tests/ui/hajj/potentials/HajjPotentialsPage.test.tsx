import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import HajjPotentialsPage from '@/components/hajj/potentials/HajjPotentialsPage';

import { potentialList, potentialRow } from '../../../stubs/hajj-potential';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #860: the potentials list.

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  params: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => mocks.params(),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useHajjPotentials', () => ({ useHajjPotentials: mocks.query }));

async function renderPage(locale: EnabledLocale = 'nl') {
  const Intl = await intlWrapper(locale);
  return render(<HajjPotentialsPage />, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={new QueryClient()}>
        <Intl>{children}</Intl>
      </QueryClientProvider>
    ),
  });
}

function loaded(data: ReturnType<typeof potentialList>) {
  mocks.query.mockReturnValue({ data, isPending: false, error: null });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params.mockReturnValue(new URLSearchParams());
  loaded(potentialList());
});

describe('HajjPotentialsPage', () => {
  it('shows what is known of each potential, masked for session replays', async () => {
    await renderPage();

    const link = screen.getByRole('link', { name: 'anass' });
    expect(link).toHaveAttribute('href', '/dashboard/organisator/hadj/potentials/pot-1');
    expect(link.closest('[data-ph-mask]')).not.toBeNull();
    expect(screen.getByText('2 van 6 velden')).toBeInTheDocument();
    expect(screen.getByText('Pasfoto')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Onvolledig/ })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/potentials?seizoen=hadj-2027&status=incomplete',
    );
  });

  it('says so when there is no name yet', async () => {
    loaded(potentialList({ rows: [potentialRow({ name: '' })] }));

    await renderPage('en');

    expect(screen.getByRole('link', { name: 'No name yet' })).toBeInTheDocument();
  });

  it.each([
    ['', { all: 0 }, 'Er zijn nog geen potentials voor dit seizoen.'],
    ['status=handled', { all: 2 }, 'Er zijn geen potentials met deze status.'],
    ['q=zz', { all: 2 }, 'Geen potentials gevonden voor “zz”.'],
  ])('words the empty list for "%s"', async (query, counts, text) => {
    mocks.params.mockReturnValue(new URLSearchParams(query));
    loaded(
      potentialList({
        rows: [],
        total: 0,
        counts: { new: 0, incomplete: 0, handled: 0, ...counts },
      }),
    );

    await renderPage();

    expect(screen.getByText(text, { exact: false })).toBeInTheDocument();
  });

  it('renders in Arabic', async () => {
    await renderPage('ar');

    expect(screen.getByRole('table', { name: 'المهتمون' })).toBeInTheDocument();
  });

  it('is not found with the module off', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.query.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new HajjDashboardHttpError(404),
    });

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND');
  });
});
