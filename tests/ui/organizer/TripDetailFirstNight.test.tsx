import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type * as Database from '@/lib/database';

import TripDetailPage from '@/app/dashboard/organisator/reizen/[id]/page';

// Card #854: a hotel stay on the trip page says when its first hotel night is.

const TRIP_ID = '00000000-0000-4000-8000-000000000001';

const mocks = vi.hoisted(() => ({
  trip: null as Record<string, unknown> | null,
  updateTrip: vi.fn(),
  createAccommodation: vi.fn(),
  updateAccommodation: vi.fn(),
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
vi.mock('@/lib/database', async (importOriginal) => {
  const actual = await importOriginal<typeof Database>();
  return {
    ...actual,
    tripService: {
      ...actual.tripService,
      update: mocks.updateTrip,
      createAccommodation: mocks.createAccommodation,
      updateAccommodation: mocks.updateAccommodation,
    },
  };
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
  useSessionGuard: () => ({
    handleSessionError: () => false,
    saveDraft: () => undefined,
    ensureSession: async () => true,
    handleSessionExpired: () => undefined,
  }),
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

function renderTrip(...stays: Record<string, unknown>[]) {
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
    accommodations: stays,
    city_count: 1,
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

const FIELD_LABEL = 'Eerste hotelnacht';
const SAVE = { name: 'Opslaan' };

// The stay section and the trip's own header each open the stay rows.
async function openStaySection() {
  const title = await screen.findByRole('heading', { name: 'Verblijf' });
  const header = title.parentElement as HTMLElement;
  fireEvent.click(within(header).getByRole('button', { name: 'Bewerken' }));
}

async function openTripHeader() {
  const buttons = await screen.findAllByRole('button', { name: 'Bewerken' });
  fireEvent.click(buttons[0]);
}

const setDate = (input: HTMLElement, value: string) =>
  fireEvent.change(input, { target: { value } });

async function savedStay() {
  await waitFor(() => expect(mocks.updateAccommodation).toHaveBeenCalled());
  const [id, payload] = mocks.updateAccommodation.mock.calls[0];
  expect(id).toBe('stay-1');
  return payload as Record<string, unknown>;
}

describe.each([
  ['the stay section', openStaySection],
  ['the trip header', openTripHeader],
])('the first night in the stay form, opened from %s', (_name, open) => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('saves the chosen date and shows what it means', async () => {
    renderTrip({ ...STAY, first_night_date: null });
    await open();

    const input = screen.getByLabelText(FIELD_LABEL);
    expect(input).toHaveAccessibleDescription(
      'De eerste nacht dat de kamer nodig is. Leeg = de dag van inchecken.',
    );
    setDate(input, '2099-05-01');
    fireEvent.click(screen.getAllByRole('button', SAVE)[0]);

    expect((await savedStay()).first_night_date).toBe('2099-05-01');
  });

  it('keeps the first night when the check-in date changes', async () => {
    // A check-in other than the trip's start date, so the field can be found by its value.
    renderTrip({ ...STAY, check_in_date: '2099-05-03', first_night_date: '2099-05-01' });
    await open();

    setDate(screen.getByDisplayValue('2099-05-03'), '2099-05-04');
    fireEvent.click(screen.getAllByRole('button', SAVE)[0]);

    expect(await savedStay()).toMatchObject({
      check_in_date: '2099-05-04',
      first_night_date: '2099-05-01',
    });
  });

  it('stores no first night for an emptied field', async () => {
    renderTrip({ ...STAY, first_night_date: '2099-05-01' });
    await open();

    setDate(screen.getByLabelText(FIELD_LABEL), '');
    fireEvent.click(screen.getAllByRole('button', SAVE)[0]);

    expect((await savedStay()).first_night_date).toBeNull();
  });
});

describe('the first night of a stay added on the trip page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createAccommodation.mockResolvedValue({ id: 'stay-2' });
  });

  async function addStay() {
    renderTrip(STAY);
    await openTripHeader();
    fireEvent.change(screen.getByDisplayValue('1'), { target: { value: '2' } });
  }

  async function createdStay() {
    fireEvent.click(screen.getAllByRole('button', SAVE)[0]);
    await waitFor(() => expect(mocks.createAccommodation).toHaveBeenCalled());
    return mocks.createAccommodation.mock.calls[0][1] as Record<string, unknown>;
  }

  it('is not set unless the organizer fills it in', async () => {
    await addStay();

    expect((await createdStay()).first_night_date).toBeNull();
  });

  it('is the date the organizer filled in', async () => {
    await addStay();
    setDate(screen.getAllByLabelText(FIELD_LABEL)[1], '2099-05-04');

    expect((await createdStay()).first_night_date).toBe('2099-05-04');
  });
});

describe('an upgrade hotel', () => {
  it('has no first night field of its own', async () => {
    const upgrade = { ...STAY, id: 'stay-up', upgrade_of_id: 'stay-1', hotel_name: 'Hilton' };
    renderTrip(STAY, upgrade);
    await openStaySection();

    expect(screen.getAllByLabelText(FIELD_LABEL)).toHaveLength(1);
  });
});
