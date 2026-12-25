import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import TripDetailPage from '@/app/dashboard/organisator/reizen/[id]/page';

// Card #766: a Hajj trip has no booking. Its page shows the trip, the pilgrims and the settings,
// and nothing that only a booking fills.

const TRIP_ID = '00000000-0000-4000-8000-000000000001';

const mocks = vi.hoisted(() => ({
  trip: null as Record<string, unknown> | null,
  reads: [] as string[],
}));

// Every query answers with nothing; only the tables asked for are recorded.
vi.mock('@/lib/supabase/client', () => {
  const chain = (): unknown =>
    new Proxy(() => undefined, {
      get: (_target, property) => {
        if (property === 'then') {
          return (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null });
        }
        if (property === 'maybeSingle' || property === 'single') {
          return async () => ({ data: null, error: null });
        }
        return () => chain();
      },
    });
  const client = {
    from: (table: string) => {
      mocks.reads.push(table);
      return chain();
    },
    rpc: () => chain(),
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'token' } } }),
      getUser: async () => ({ data: { user: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
    channel: () => chain(),
    removeChannel: () => undefined,
  };
  return { supabase: client };
});
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: TRIP_ID }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => `/dashboard/organisator/reizen/${TRIP_ID}`,
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useSessionGuard', () => ({
  useSessionGuard: () => ({ handleSessionError: () => false, saveDraft: () => undefined }),
}));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({
    data: { id: 'user-1', organization_id: 'org-1', role: 'organizer', roles: ['organizer'] },
    isPending: false,
  }),
}));
vi.mock('@/hooks/queries/useTrips', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTripDetails: () => ({ data: mocks.trip, isPending: false, isError: false }),
}));

const BOOKING_TABLES = ['bookings', 'trip_booking_settings', 'organization_booking_settings'];

function trip(type: 'umrah' | 'hajj') {
  return {
    id: TRIP_ID,
    organization_id: 'org-1',
    trip_name: 'Reis 2099',
    trip_code: 'UMR-1',
    start_date: '2099-05-01',
    end_date: '2099-05-21',
    status: 'planned',
    type,
    pilgrims: [{ id: 'pilgrim-1', first_name: 'Yassin', last_name: 'Bakkali' }],
    groups: [],
    accommodations: [],
    flights: [],
    transport: [],
    guides: [],
    documents: [],
  };
}

const IntlWrapper = await intlWrapper('nl');

function renderTrip(type: 'umrah' | 'hajj') {
  mocks.trip = trip(type);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <IntlWrapper>
        <TripDetailPage />
      </IntlWrapper>
    </QueryClientProvider>,
  );
}

async function openStatistics() {
  fireEvent.click(await screen.findByRole('button', { name: 'Statistieken & Configuratie' }));
}

beforeEach(() => {
  mocks.reads.length = 0;
});

describe('the page of an Umrah trip', () => {
  it('has the booking settings tab and no Hajj badge', async () => {
    renderTrip('umrah');

    expect(await screen.findByRole('button', { name: 'Boeking-instellingen' })).toBeInTheDocument();
    expect(screen.queryByText('Hadj')).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Extra/ })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Boeking/ })).toBeInTheDocument();
  });

  it('shows the bookings, the revenue and the payment reminder under statistics', async () => {
    renderTrip('umrah');

    await openStatistics();

    expect(screen.getByRole('heading', { name: /Boekingen/ })).toBeInTheDocument();
    expect(screen.getByText(/Betaalherinnering/)).toBeInTheDocument();
  });
});

describe('the page of a Hajj trip', () => {
  it('carries a Hajj badge and no booking settings tab', async () => {
    renderTrip('hajj');

    expect(await screen.findByText('Hadj')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Boeking-instellingen' })).not.toBeInTheDocument();
  });

  it('lists the pilgrims without extras and booking columns', async () => {
    renderTrip('hajj');

    expect(await screen.findByText('Bakkali')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Extra/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Boeking/ })).not.toBeInTheDocument();
  });

  it('shows no bookings, revenue or payment reminder and reads no booking data', async () => {
    renderTrip('hajj');

    await openStatistics();

    expect(screen.queryByRole('heading', { name: /Boekingen/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Betaalherinnering/)).not.toBeInTheDocument();
    expect(mocks.reads.filter((table) => BOOKING_TABLES.includes(table))).toEqual([]);
  });
});
