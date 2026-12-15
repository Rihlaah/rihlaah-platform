import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import {
  buildAnalyticsView,
  buildEmptyAnalyticsView,
} from '@/lib/services/hajj-analytics-dashboard/build-analytics-view';
import HajjAnalyticsPage from '@/components/hajj/analytics/HajjAnalyticsPage';

import { fixtureSummary, seasonContent } from '../../../stubs/hajj-analytics-summary';
import { intlRenderers } from '../../../stubs/intl-render';

const { render } = intlRenderers();

// Card #687: the analytics page: states, season and period in the URL.

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  query: vi.fn(),
  searchParams: { value: '' },
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(mocks.searchParams.value),
  notFound: mocks.notFound,
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useHajjAnalytics', () => ({
  useHajjAnalytics: (filters: unknown) => mocks.query(filters),
}));

const MAY = { id: 's2', slug: 'hadj-mei-2027', name: 'Hadj mei 2027', registrationCount: 5 };
const JUNE = { id: 's1', slug: 'hadj-juni-2026', name: 'Hadj juni 2026', registrationCount: 1 };

function loaded(overrides: Record<string, unknown> = {}) {
  return {
    data: buildAnalyticsView({
      summary: fixtureSummary,
      season: seasonContent(),
      seasons: [MAY, JUNE],
      selected: MAY,
    }),
    isPending: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.searchParams.value = '';
  mocks.query.mockReturnValue(loaded());
});

describe('HajjAnalyticsPage', () => {
  it('shows the title, the filters and the blocks', () => {
    render(<HajjAnalyticsPage />);

    expect(screen.getByRole('heading', { name: 'Hadj-analyse', level: 1 })).toBeInTheDocument();
    expect(screen.getByLabelText('Seizoen')).toHaveValue('hadj-mei-2027');
    expect(screen.getByLabelText('Periode')).toHaveValue('season');
    expect(screen.getByRole('region', { name: 'Aanmeldfunnel' })).toBeInTheDocument();
  });

  it('reads the whole season (no bounds) by default', () => {
    render(<HajjAnalyticsPage />);

    expect(mocks.query).toHaveBeenCalledWith({ season: null, from: null, to: null });
  });

  it('reads bounds for a period taken from the URL', () => {
    mocks.searchParams.value = 'season=hadj-juni-2026&period=7days';

    render(<HajjAnalyticsPage />);

    const filters = mocks.query.mock.calls[0][0];
    expect(filters.season).toBe('hadj-juni-2026');
    expect(filters.from).toEqual(expect.any(String));
    expect(filters.to).toEqual(expect.any(String));
  });

  it('writes a changed period to the URL', async () => {
    render(<HajjAnalyticsPage />);

    await userEvent.selectOptions(screen.getByLabelText('Periode'), 'Laatste 30 dagen');

    expect(mocks.replace).toHaveBeenCalledWith(
      '/dashboard/organisator/hadj/analytics?period=30days',
    );
  });

  it('writes a changed season to the URL and keeps the period', async () => {
    mocks.searchParams.value = 'period=7days';
    render(<HajjAnalyticsPage />);

    await userEvent.selectOptions(screen.getByLabelText('Seizoen'), 'hadj-juni-2026');

    expect(mocks.replace).toHaveBeenCalledWith(
      '/dashboard/organisator/hadj/analytics?season=hadj-juni-2026&period=7days',
    );
  });

  it('shows two date fields for a custom period and a hint until both are filled in', () => {
    mocks.searchParams.value = 'period=custom';

    render(<HajjAnalyticsPage />);

    expect(screen.getByLabelText('Van')).toBeInTheDocument();
    expect(screen.getByLabelText('Tot en met')).toBeInTheDocument();
    expect(screen.getByText(/Kies een begindatum en een einddatum/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Aanmeldfunnel' })).not.toBeInTheDocument();
  });

  it('shows a loading state while the first answer is awaited', () => {
    mocks.query.mockReturnValue(loaded({ data: undefined, isPending: true }));

    render(<HajjAnalyticsPage />);

    expect(screen.getByRole('status', { name: 'Laden' })).toBeInTheDocument();
  });

  it('shows an error with a retry button', async () => {
    const refetch = vi.fn();
    mocks.query.mockReturnValue(loaded({ data: undefined, error: new Error('x'), refetch }));

    render(<HajjAnalyticsPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(refetch).toHaveBeenCalled();
  });

  it('says so when the organisation has no season yet', () => {
    mocks.query.mockReturnValue(loaded({ data: buildEmptyAnalyticsView([]) }));

    render(<HajjAnalyticsPage />);

    expect(screen.getByText('Er is nog geen seizoen om te meten.')).toBeInTheDocument();
  });

  it('answers not found when the API does', () => {
    mocks.query.mockReturnValue(
      loaded({ data: undefined, error: new HajjDashboardHttpError(404) }),
    );

    expect(() => render(<HajjAnalyticsPage />)).toThrow('NEXT_NOT_FOUND');
  });
});
