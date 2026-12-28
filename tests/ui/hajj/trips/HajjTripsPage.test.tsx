import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import HajjTripsPage from '@/app/dashboard/organisator/hadj/reizen/page';

// Card #766: the Hajj trips of the organisation, in the Hadj section. With the module off the
// trips can be read but no new one can be made.

const mocks = vi.hoisted(() => ({
  state: { value: 'on' as 'on' | 'read-only' },
  getTrips: vi.fn(),
  push: vi.fn(),
}));

vi.mock('@/hooks/useHajjModuleEnabled', () => ({ useHajjModuleState: () => mocks.state.value }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/lib/database', () => ({
  tripService: { getSummaryByOrganizationId: mocks.getTrips },
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));

const TRIP = {
  id: 'trip-1',
  trip_name: 'Hadj 2099',
  start_date: '2099-05-01',
  end_date: '2099-05-21',
  status: 'planned',
  pilgrim_count: 42,
};

const IntlWrapper = await intlWrapper('nl');

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <IntlWrapper>
        <HajjTripsPage />
      </IntlWrapper>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.state.value = 'on';
  mocks.getTrips.mockResolvedValue([TRIP]);
});

describe('the Hadj-reizen page', () => {
  it('lists the Hajj trips with their dates, pilgrims and status', async () => {
    renderPage();

    expect(await screen.findByText('Hadj 2099')).toBeInTheDocument();
    expect(mocks.getTrips).toHaveBeenCalledWith('org-1', 'hajj');
    expect(screen.getByText('01-05-2099')).toBeInTheDocument();
    expect(screen.getByText('21-05-2099')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('Gepland')).toBeInTheDocument();
  });

  it('opens the trip on its normal trip page', async () => {
    renderPage();

    fireEvent.click(await screen.findByText('Hadj 2099'));

    expect(mocks.push).toHaveBeenCalledWith('/dashboard/organisator/reizen/trip-1');
  });

  it('opens the new-trip wizard with Hadj chosen', async () => {
    renderPage();

    expect(await screen.findByRole('link', { name: 'Hadj-reis aanmaken' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/reizen/nieuw?type=hajj',
    );
  });

  it('says so when there is no Hajj trip yet', async () => {
    mocks.getTrips.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText('Er zijn nog geen Hadj-reizen.')).toBeInTheDocument();
  });

  it('says so when the trips cannot be read', async () => {
    mocks.getTrips.mockRejectedValue(new Error('offline'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'De Hadj-reizen konden niet worden geladen.',
    );
  });

  it('is read-only with the module off', async () => {
    mocks.state.value = 'read-only';
    renderPage();

    expect(await screen.findByText('Hadj 2099')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Hadj-reis aanmaken' })).not.toBeInTheDocument();
    expect(
      screen.getByText('De Hadj-module staat uit. Deze reizen zijn alleen-lezen.'),
    ).toBeInTheDocument();
  });
});
