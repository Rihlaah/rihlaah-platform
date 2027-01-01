import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import TripDetailPage from '@/app/dashboard/organisator/reizen/[id]/page';

// Card #766: a Hajj trip has no booking. Its page shows the trip, the pilgrims and the settings,
// and nothing that only a booking fills.

const TRIP_ID = '00000000-0000-4000-8000-000000000001';

const mocks = vi.hoisted(() => ({
  trip: null as Record<string, unknown> | null,
  reads: [] as string[],
  overview: vi.fn(),
  runTrip: vi.fn(),
  hajj: vi.fn(),
  converted: vi.fn(),
}));

vi.mock('@/lib/repositories/hajj-trip-conversions-repository', () => ({
  countConvertedHajjRegistrations: mocks.converted,
}));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  fetchHajjDashboard: mocks.hajj,
  sendHajjRequest: vi.fn(),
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
vi.mock('@/lib/actions/trip-room-assignment', () => ({
  getTripRunOverviewAction: mocks.overview,
  runTripRoomAssignment: mocks.runTrip,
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

function renderTrip(type: 'umrah' | 'hajj', overrides: Record<string, unknown> = {}) {
  mocks.trip = { ...trip(type), ...overrides };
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
  mocks.hajj.mockReset();
  mocks.converted.mockReset();
  mocks.converted.mockResolvedValue(0);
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

// What the trip reads give for a Hajj trip of an organisation with the module off.
const READ_ONLY = { status: 'archived', hajj_read_only: true };
const READ_ONLY_NOTICE = 'De Hadj-module staat uit. Deze reis is alleen-lezen.';

describe('the page of a Hajj trip with the module off', () => {
  it('says it is read-only and offers no way to rename, delete or add', async () => {
    renderTrip('hajj', READ_ONLY);

    expect(await screen.findByText(READ_ONLY_NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bewerken' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Toevoegen' })).not.toBeInTheDocument();
  });

  it('can be renamed and added to with the module on', async () => {
    renderTrip('hajj');

    await screen.findByText('Hadj');
    expect(screen.getAllByRole('button', { name: 'Bewerken' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Toevoegen' }).length).toBeGreaterThan(0);
  });

  it('locks the trip settings', async () => {
    renderTrip('hajj', READ_ONLY);

    await openStatistics();

    const heading = screen.getByRole('heading', { name: /Configuratie/ });
    expect(heading.closest('fieldset')).toBeDisabled();
  });

  it('keeps the settings of a Hajj trip open with the module on', async () => {
    renderTrip('hajj');

    await openStatistics();

    const heading = screen.getByRole('heading', { name: /Configuratie/ });
    expect(heading.closest('fieldset')).not.toBeDisabled();
    expect(screen.queryByText(READ_ONLY_NOTICE)).not.toBeInTheDocument();
  });
});

// Card #766: an upgrade hotel is a paid booking extra, so a Hajj trip has none. Its stays stay.
const STAYS = [
  { id: 'stay-1', city: 'Mekka', hotel_name: 'Voco', upgrade_of_id: null },
  { id: 'stay-2', city: 'Mekka', hotel_name: 'Address', upgrade_of_id: 'stay-1' },
];
const UPGRADE_TITLE = /↳ Upgradehotel/;
const ADD_UPGRADE = /Upgradehotel toevoegen/;

async function editStays() {
  const heading = await screen.findByRole('heading', { name: 'Verblijf' });
  const card = heading.closest('div.bg-white') as HTMLElement;
  fireEvent.click(within(card).getByRole('button', { name: 'Bewerken' }));
}

describe('upgrade hotels on the trip page', () => {
  it('shows the upgrade hotel of an Umrah stay', async () => {
    renderTrip('umrah', { accommodations: STAYS });

    expect(await screen.findByText(UPGRADE_TITLE)).toBeInTheDocument();
  });

  it('shows the stays of a Hajj trip without the upgrade hotel', async () => {
    renderTrip('hajj', { accommodations: STAYS });

    expect((await screen.findAllByText('Voco')).length).toBeGreaterThan(0);
    expect(screen.queryByText(UPGRADE_TITLE)).not.toBeInTheDocument();
  });

  it('offers to add one while the stays of an Umrah trip are edited', async () => {
    renderTrip('umrah', { accommodations: [STAYS[0]] });

    await editStays();

    expect(screen.getByRole('button', { name: ADD_UPGRADE })).toBeInTheDocument();
  });

  it('offers none while the stays of a Hajj trip are edited', async () => {
    renderTrip('hajj', { accommodations: [STAYS[0]] });

    await editStays();

    expect(screen.queryByRole('button', { name: ADD_UPGRADE })).not.toBeInTheDocument();
  });
});

// Card #866: one automatic run for all hotels of the trip.
describe('assigning the rooms on the trip page', () => {
  const ASSIGN = { name: 'Automatisch indelen' };

  /** The room endpoints of a hotel: one room type, nobody in a room. */
  function serveRoomTypes() {
    const answer = async (url: string) =>
      Response.json(url.endsWith('/room-type-counts') ? [{ room_type: '2-persoons' }] : []);
    const read = vi.fn(answer);
    vi.stubGlobal('fetch', read);
    return () => read.mock.calls.filter(([url]) => url.endsWith('/room-assignments')).length;
  }

  afterEach(() => vi.unstubAllGlobals());

  it('runs all hotels and reads the rooms again', async () => {
    const roomReads = serveRoomTypes();
    const hotels = [
      {
        accommodationId: 'stay-1',
        hotelName: 'Voco',
        hasAvailability: true,
        hasAssignments: false,
      },
    ];
    mocks.overview.mockResolvedValue({ hotels, kept: [] });
    mocks.runTrip.mockResolvedValue({ success: true, hotels: [], errors: [] });
    renderTrip('umrah', { accommodations: STAYS });
    await vi.waitFor(() => expect(screen.getByRole('button', ASSIGN)).toBeEnabled());
    const readsBefore = roomReads();

    fireEvent.click(screen.getByRole('button', ASSIGN));
    fireEvent.click(await screen.findByRole('button', { name: 'Indelen' }));

    expect(await screen.findByText('Resultaat van de kamerindeling')).toBeInTheDocument();
    expect(mocks.runTrip).toHaveBeenCalledWith(TRIP_ID, 'rebuild');
    await vi.waitFor(() => expect(roomReads()).toBe(readsBefore + STAYS.length));
  });

  it('gives a hint instead when no hotel has room availability', async () => {
    renderTrip('umrah', { accommodations: STAYS });

    expect(await screen.findByText(/Vul eerst bij een hotel/)).toBeInTheDocument();
    expect(screen.getByRole('button', ASSIGN)).toBeDisabled();
  });

  it('offers no run on an archived trip', async () => {
    renderTrip('umrah', { accommodations: STAYS, status: 'archived' });

    await screen.findByText('Bakkali');
    expect(screen.queryByRole('button', ASSIGN)).not.toBeInTheDocument();
  });
});

// Card #773: a traveller of a converted registration leaves through the hajj dialog; a pilgrim
// added by hand through the normal one.
const NORMAL_QUESTION = 'Weet je zeker dat je de pelgrim uit deze reis wilt verwijderen?';

async function clickRemove() {
  await screen.findByText('Bakkali');
  fireEvent.click(screen.getByRole('button', { name: 'Verwijder' }));
}

describe('removing a pilgrim on the trip page', () => {
  it('asks the reason for the last traveller of a hajj registration', async () => {
    mocks.hajj.mockResolvedValue({ hajjTraveller: true, lastTraveller: true });
    renderTrip('hajj');

    await clickRemove();

    expect(await screen.findByRole('radio', { name: /Verkeerde reis/ })).toBeInTheDocument();
    expect(screen.queryByText(NORMAL_QUESTION)).not.toBeInTheDocument();
  });

  it('asks the normal question for a pilgrim added by hand', async () => {
    mocks.hajj.mockResolvedValue({ hajjTraveller: false, lastTraveller: false });
    renderTrip('hajj');

    await clickRemove();

    expect(await screen.findByText(NORMAL_QUESTION)).toBeInTheDocument();
  });

  it('asks nothing about hajj on an Umrah trip', async () => {
    renderTrip('umrah');

    await clickRemove();

    expect(screen.getByText(NORMAL_QUESTION)).toBeInTheDocument();
    expect(mocks.hajj).not.toHaveBeenCalled();
  });
});

// Card #773: deleting a hajj trip puts its converted registrations back.
const DELETE_QUESTION = /deze reis wilt verwijderen/;
const CONVERTED_NOTE = /2 omgezette hadjaanmeldingen.*Pakket gekocht/;

async function askToDelete() {
  await screen.findByText('Bakkali');
  fireEvent.click(screen.getAllByRole('button', { name: 'Bewerken' })[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Verwijderen' }));
  return screen.findByText(DELETE_QUESTION);
}

describe('deleting a trip', () => {
  it('says what happens to the converted registrations of a Hajj trip', async () => {
    mocks.converted.mockResolvedValue(2);
    renderTrip('hajj');

    await askToDelete();

    expect(await screen.findByText(CONVERTED_NOTE)).toBeInTheDocument();
    expect(mocks.converted).toHaveBeenCalledWith(TRIP_ID);
  });

  it('adds nothing for a Hajj trip without converted registrations', async () => {
    renderTrip('hajj');

    await askToDelete();

    await vi.waitFor(() => expect(mocks.converted).toHaveBeenCalled());
    expect(screen.queryByText(/omgezette hadjaanmelding/)).not.toBeInTheDocument();
  });

  it('counts nothing on an Umrah trip', async () => {
    renderTrip('umrah');

    await askToDelete();

    expect(mocks.converted).not.toHaveBeenCalled();
  });
});
