import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import TripDetailPage from '@/app/dashboard/organisator/reizen/[id]/page';

// Card #854: a hotel stay on the trip page says when its first hotel night is.

const TRIP_ID = '00000000-0000-4000-8000-000000000001';

const mocks = vi.hoisted(() => ({ trip: null as Record<string, unknown> | null }));

// Every query answers with nothing.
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
    from: () => chain(),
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
vi.mock('@/lib/actions/trip-room-assignment', () => ({
  getTripRunOverviewAction: vi.fn(),
  runTripRoomAssignment: vi.fn(),
}));
vi.mock('@/lib/actions/app-access', () => ({ getTripAppStatuses: async () => [] }));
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

const STAY = {
  id: 'stay-1',
  city: 'Medina',
  hotel_name: 'Anwar',
  check_in_date: '2099-05-02',
  check_out_date: '2099-05-05',
};

const IntlWrapper = await intlWrapper('nl');

function renderTrip(stay: Record<string, unknown>) {
  mocks.trip = {
    id: TRIP_ID,
    organization_id: 'org-1',
    trip_name: 'Reis 2099',
    trip_code: 'UMR-1',
    start_date: '2099-05-02',
    end_date: '2099-05-05',
    status: 'planned',
    type: 'umrah',
    pilgrims: [],
    groups: [],
    accommodations: [stay],
    flights: [],
    transport: [],
    guides: [],
    documents: [],
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <IntlWrapper>
        <TripDetailPage />
      </IntlWrapper>
    </QueryClientProvider>,
  );
}

const FIRST_NIGHT = /Eerste hotelnacht/;

describe('the hotel stays of a trip', () => {
  it('name the first hotel night next to the check-in', async () => {
    renderTrip({ ...STAY, first_night_date: '2099-05-01' });

    expect(await screen.findByText('Eerste hotelnacht: 01-05-2099')).toBeInTheDocument();
  });

  it('say nothing about it for a stay without an own first night', async () => {
    renderTrip({ ...STAY, first_night_date: null });

    expect((await screen.findAllByText('Anwar')).length).toBeGreaterThan(0);
    expect(screen.queryByText(FIRST_NIGHT)).not.toBeInTheDocument();
  });
});
