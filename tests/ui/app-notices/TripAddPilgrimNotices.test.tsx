import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type * as PilgrimRepository from '@/lib/repositories/pilgrim-repository';

import TripDetailPage from '@/app/dashboard/organisator/reizen/[id]/page';

// Card #819: what the trip page shows after adding a pilgrim for an app that
// takes no new people, or that has no account pages for an activation mail.

const TRIP_ID = '00000000-0000-4000-8000-000000000001';

const mocks = vi.hoisted(() => ({
  trip: null as Record<string, unknown> | null,
  reads: [] as string[],
  available: vi.fn(),
}));

vi.mock('@/lib/repositories/pilgrim-repository', async (importOriginal) => {
  const actual = await importOriginal<typeof PilgrimRepository>();
  return {
    ...actual,
    pilgrimService: { ...actual.pilgrimService, getAvailableForTrip: mocks.available },
  };
});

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

const DISABLED =
  'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';
const NOTICE =
  "De pelgrim is aan de reis toegevoegd. Er is geen activatiemail verstuurd: geen accountpagina's ingesteld voor deze app.";

const fetchMock = vi.fn();
const IntlWrapper = await intlWrapper('nl');

const TRIP = {
  id: TRIP_ID,
  organization_id: 'org-1',
  trip_name: 'Reis 2099',
  trip_code: 'UMR-1',
  start_date: '2099-05-01',
  end_date: '2099-05-21',
  status: 'planned',
  type: 'umrah',
  pilgrims: [],
  groups: [],
  accommodations: [],
  flights: [],
  transport: [],
  guides: [],
  documents: [],
};

function answerAdd(body: object, status = 200) {
  fetchMock.mockImplementation(async (url: string) =>
    url === `/api/trips/${TRIP_ID}/pilgrims` ? Response.json(body, { status }) : Response.json({}),
  );
}

async function addPilgrim() {
  mocks.trip = TRIP;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <IntlWrapper>
        <TripDetailPage />
      </IntlWrapper>
    </QueryClientProvider>,
  );
  const [openButton] = await screen.findAllByRole('button', { name: 'Toevoegen' });
  fireEvent.click(openButton);
  const name = await screen.findByText(/Yassin Bakkali/);
  fireEvent.click(within(name.closest('div.justify-between')!).getByRole('button'));
}

async function chooseRoomTypeAndAdd() {
  const roomType = screen.getByRole('option', { name: 'Selecteer kamertype' }).closest('select')!;
  await userEvent.selectOptions(roomType, roomType.options[1]);
  const actions = screen.getByRole('button', { name: 'Terug' }).parentElement!;
  await userEvent.click(within(actions).getByRole('button', { name: 'Toevoegen' }));
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
}

beforeEach(() => {
  mocks.available.mockResolvedValue([
    { id: 'pilgrim-1', first_name: 'Yassin', last_name: 'Bakkali', email: 'y@example.test' },
  ]);
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('adding a pilgrim on the trip page', () => {
  it('says in the dialog that the app is disabled and keeps the trip on screen', async () => {
    answerAdd({ code: 'APP_DISABLED', error: DISABLED }, 409);
    await addPilgrim();
    await chooseRoomTypeAndAdd();

    expect(await screen.findByRole('alert')).toHaveTextContent(DISABLED);
    expect(screen.queryByText('Reis niet gevonden')).not.toBeInTheDocument();
  });

  it('says that no activation mail went out', async () => {
    answerAdd({ success: true, accountPagesMissing: true });
    await addPilgrim();
    await chooseRoomTypeAndAdd();

    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
  });

  it('marks a staff pilgrim in the list (card #869)', async () => {
    mocks.available.mockResolvedValue([
      { id: 'p-1', first_name: 'Yassin', last_name: 'Bakkali', email: 'y@example.test' },
      { id: 'p-2', first_name: 'Amina', last_name: 'Idrissi', email: 'a@x.test', is_staff: true },
    ]);
    answerAdd({ success: true });
    await addPilgrim();
    fireEvent.click(screen.getByRole('button', { name: 'Terug' }));

    expect(await screen.findByText(/Amina Idrissi/)).toHaveTextContent('Reismedewerker');
    expect(screen.getByText(/Yassin Bakkali/)).not.toHaveTextContent('Reismedewerker');
  });
});
