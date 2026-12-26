import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { NoAccessReason, PilgrimAppStatus } from '@/lib/types/app-access';

import TripDetailPage from '@/app/dashboard/organisator/reizen/[id]/page';

// Card #827: the app status per pilgrim, with totals and a filter over all pages of the list.

const TRIP_ID = '00000000-0000-4000-8000-000000000001';
const PILGRIM_COUNT = 12;

const mocks = vi.hoisted(() => ({
  trip: null as Record<string, unknown> | null,
  statuses: vi.fn(),
}));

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
vi.mock('@/lib/actions/app-access', () => ({ getTripAppStatuses: mocks.statuses }));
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

const pilgrimIds = Array.from({ length: PILGRIM_COUNT }, (_, index) => `p-${index + 1}`);

function statusOf(pilgrimId: string, overrides: Partial<PilgrimAppStatus>): PilgrimAppStatus {
  return {
    tripId: TRIP_ID,
    pilgrimId,
    userId: `user-${pilgrimId}`,
    status: 'opened',
    reason: null,
    accessFrom: null,
    invitedAt: null,
    openedAt: '2098-01-01T10:00:00Z',
    viaName: null,
    ...overrides,
  };
}

const withoutAccess = (reason: NoAccessReason, accessFrom: string | null = null) =>
  ({ status: 'no_access', reason, accessFrom, openedAt: null }) as const;

const IntlWrapper = await intlWrapper('nl');

function renderTrip() {
  mocks.trip = {
    id: TRIP_ID,
    organization_id: 'org-1',
    trip_name: 'Reis 2099',
    trip_code: 'UMR-1',
    start_date: '2099-05-01',
    end_date: '2099-05-21',
    status: 'planned',
    type: 'umrah',
    // Sorted by last name: the last two are on the second page.
    pilgrims: pilgrimIds.map((id, index) => ({
      id,
      first_name: `Voornaam${index + 1}`,
      last_name: `Naam${String(index + 1).padStart(2, '0')}`,
    })),
    groups: [],
    accommodations: [],
    flights: [],
    transport: [],
    guides: [],
    documents: [],
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <IntlWrapper>
        <TripDetailPage />
      </IntlWrapper>
    </QueryClientProvider>,
  );
}

const rowOf = (position: number) =>
  screen.getByRole('row', { name: new RegExp(`^Voornaam${position} `) });

beforeEach(() => {
  mocks.statuses.mockResolvedValue([
    statusOf('p-1', withoutAccess('deposit_open')),
    statusOf('p-2', withoutAccess('too_early', '2099-04-01')),
    statusOf('p-3', { status: 'invited', invitedAt: new Date().toISOString() }),
    statusOf('p-4', { status: 'activated', viaName: 'Naam03' }),
    ...pilgrimIds.slice(4, 11).map((id) => statusOf(id, {})),
    statusOf('p-12', withoutAccess('profile_open')),
  ]);
});

it('shows the status of each pilgrim with why or since when', async () => {
  renderTrip();
  await screen.findByText('Aanbetaling open');

  expect(within(rowOf(1)).getByText('Geen toegang')).toBeInTheDocument();
  expect(within(rowOf(2)).getByText('Toegang vanaf 1 april 2099')).toBeInTheDocument();
  expect(within(rowOf(3)).getByText('Vandaag')).toBeInTheDocument();
  expect(within(rowOf(4)).getByText('Nog niet ingelogd')).toBeInTheDocument();
  expect(within(rowOf(4)).getByText('via Naam03')).toBeInTheDocument();
  expect(within(rowOf(5)).getByText('Ingelogd')).toBeInTheDocument();
});

it('counts and filters over all pages', async () => {
  renderTrip();
  const noAccess = await screen.findByRole('button', { name: 'Geen toegang: 3' });
  expect(screen.getByRole('button', { name: 'Uitgenodigd: 1' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Geactiveerd: 1' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ingelogd: 7' })).toBeInTheDocument();
  expect(screen.queryByText('Naam12')).not.toBeInTheDocument();

  await userEvent.click(noAccess);
  expect(noAccess).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('Naam12')).toBeInTheDocument();
  expect(screen.queryByText('Naam05')).not.toBeInTheDocument();

  await userEvent.click(noAccess);
  expect(screen.getByText('Naam05')).toBeInTheDocument();
});
