import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import HajjPackagesPage from '@/components/hajj/packages/HajjPackagesPage';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjPackage } from '@/lib/services/hajj-packages/hajj-package-types';
import type { ReactNode } from 'react';

// Card #765: the packages of one season: the list, the form and what may be deleted.

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  season: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useHajjSeasons', () => ({ useHajjSeason: () => mocks.season() }));
vi.mock('@/lib/repositories/hajj-season-admin-client', () => ({
  requestHajjSeasons: mocks.request,
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => 'org-1',
}));
// The overview editor of a package reads the catalogue; its own tests cover it.
vi.mock('@/hooks/queries/useReferenceData', () => ({
  useActiveCities: () => ({ data: [] }),
  useActiveAccommodations: () => ({ data: [] }),
  useActiveAirports: () => ({ data: [] }),
  useActiveAirlines: () => ({ data: [] }),
}));

const URL = '/api/organizer/hajj/seasons/s1/packages';
const TRIP_A = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Hadj A',
  startDate: '2027-05-10',
  endDate: '2027-05-30',
};
const TRIP_B = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Hadj B',
  startDate: '2027-05-12',
  endDate: '2027-06-01',
};

function hajjPackage(overrides: Partial<HajjPackage> = {}): HajjPackage {
  return {
    id: 'p1',
    name: 'Comfort',
    nusukPackageName: 'Nusuk Gold',
    category: 'Mina B',
    roomTypes: ['2-persoons', '4-persoons'],
    tripId: TRIP_A.id,
    trip: TRIP_A,
    sortOrder: 1,
    isActive: true,
    registrationCount: 0,
    ...overrides,
  };
}

const UNLINKED = hajjPackage({
  id: 'p2',
  name: 'Budget',
  nusukPackageName: null,
  category: null,
  tripId: null,
  trip: null,
  isActive: false,
  registrationCount: 1,
});

let intl: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  intl = await intlWrapper('nl');
});

function answerWith(packages: HajjPackage[]) {
  mocks.request.mockImplementation(async (_url: string, options?: { method?: string }) =>
    options?.method ? { package: hajjPackage() } : { packages, trips: [TRIP_A, TRIP_B] },
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.season.mockReturnValue({ data: { name: 'Hadj mei 2027' }, error: null });
  answerWith([hajjPackage(), UNLINKED]);
});

function renderPage() {
  const client = new QueryClient();
  const Intl = intl;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <Intl>{children}</Intl>
    </QueryClientProvider>
  );
  return render(<HajjPackagesPage seasonId="s1" />, { wrapper });
}

async function rowOf(name: string) {
  return within((await screen.findByRole('heading', { name })).closest('li') as HTMLElement);
}

function sent(method: string) {
  return mocks.request.mock.calls.filter(([, options]) => options?.method === method);
}

describe('package list', () => {
  it('shows each package with its trip, room types and registrations', async () => {
    renderPage();

    const comfort = await rowOf('Comfort');

    expect(screen.getByRole('heading', { name: 'Hadj mei 2027' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pakketten' })).toHaveAttribute('aria-current', 'page');
    expect(comfort.getByText('Nusuk Gold')).toBeInTheDocument();
    expect(comfort.getByText('Mina B')).toBeInTheDocument();
    expect(comfort.getByText('2-persoons, 4-persoons')).toBeInTheDocument();
    expect(comfort.getByText('Hadj A')).toBeInTheDocument();
    expect(comfort.getByText('10-05-2027 – 30-05-2027')).toBeInTheDocument();
    expect(comfort.getByText('0 aanmeldingen')).toBeInTheDocument();
    expect(comfort.queryByText('Inactief')).not.toBeInTheDocument();
  });

  it('warns about a package without a trip and marks an inactive one', async () => {
    renderPage();

    const budget = await rowOf('Budget');

    expect(budget.getByText('Nog geen reis gekoppeld')).toBeInTheDocument();
    expect(budget.getByText('Inactief')).toBeInTheDocument();
    expect(budget.getByText('1 aanmelding')).toBeInTheDocument();
  });

  it('offers no delete for a package that registrations chose', async () => {
    renderPage();

    const budget = await rowOf('Budget');
    const comfort = await rowOf('Comfort');

    expect(budget.queryByRole('button', { name: 'Verwijderen' })).not.toBeInTheDocument();
    expect(budget.getByRole('button', { name: 'Activeren' })).toBeInTheDocument();
    expect(comfort.getByRole('button', { name: 'Verwijderen' })).toBeInTheDocument();
    expect(comfort.getByRole('button', { name: 'Deactiveren' })).toBeInTheDocument();
  });

  it('deactivates a package', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click((await rowOf('Comfort')).getByRole('button', { name: 'Deactiveren' }));

    expect(sent('PATCH')).toEqual([[`${URL}/p1`, { method: 'PATCH', body: { isActive: false } }]]);
  });

  it('asks before deleting and then deletes', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click((await rowOf('Comfort')).getByRole('button', { name: 'Verwijderen' }));
    expect(sent('DELETE')).toEqual([]);
    expect(
      screen.getByText('Weet u zeker dat u het pakket Comfort wilt verwijderen?'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ja, verwijderen' }));

    expect(sent('DELETE')).toEqual([[`${URL}/p1`, { method: 'DELETE' }]]);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Ja, verwijderen' })).not.toBeInTheDocument(),
    );
  });

  it('keeps the question open with the reason when deleting is refused', async () => {
    const user = userEvent.setup();
    renderPage();
    const comfort = await rowOf('Comfort');
    await user.click(comfort.getByRole('button', { name: 'Verwijderen' }));
    mocks.request.mockRejectedValueOnce(new HajjSeasonApiError(409, 'Er zijn aanmeldingen.'));

    await user.click(screen.getByRole('button', { name: 'Ja, verwijderen' }));

    expect(await screen.findByText('Er zijn aanmeldingen.')).toBeInTheDocument();
  });

  it('says why an action failed', async () => {
    const user = userEvent.setup();
    renderPage();
    const comfort = await rowOf('Comfort');
    mocks.request.mockRejectedValueOnce(new HajjSeasonApiError(500));

    await user.click(comfort.getByRole('button', { name: 'Deactiveren' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Er is iets misgegaan. Probeer het later opnieuw.',
    );
  });
});

describe('package form', () => {
  it('creates a package from the empty state, offering only the Hajj trips', async () => {
    const user = userEvent.setup();
    answerWith([]);
    renderPage();

    expect(
      await screen.findByText('Er zijn nog geen pakketten voor dit seizoen.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pakket toevoegen' }));
    const trip = screen.getByLabelText('Gekoppelde hadj-reis');
    expect(
      within(trip)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      'Geen reis',
      'Hadj A (10-05-2027 – 30-05-2027)',
      'Hadj B (12-05-2027 – 01-06-2027)',
    ]);
    expect(
      screen.getByText('Reeds ingedeelde aanmeldingen blijven op hun reis'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Naam'), 'Comfort');
    await user.click(screen.getByRole('checkbox', { name: '3-persoons' }));
    await user.selectOptions(trip, TRIP_B.id);
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(sent('POST')).toEqual([
      [
        URL,
        {
          method: 'POST',
          body: {
            name: 'Comfort',
            nusukPackageName: '',
            category: '',
            roomTypes: ['3-persoons'],
            tripId: TRIP_B.id,
            sortOrder: '0',
          },
        },
      ],
    ]);
    await waitFor(() => expect(screen.queryByLabelText('Naam')).not.toBeInTheDocument());
  });

  it('checks the name and the room types before sending', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Pakket toevoegen' }));
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(screen.getByText('Vul een naam in van maximaal 100 tekens.')).toBeInTheDocument();
    expect(screen.getByText('Kies minimaal één kamertype.')).toBeInTheDocument();
    expect(sent('POST')).toEqual([]);
  });

  it('edits a package and shows what the server says about a field', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click((await rowOf('Comfort')).getByRole('button', { name: 'Bewerken' }));
    expect(screen.getByLabelText('Naam')).toHaveValue('Comfort');
    expect(screen.getByRole('checkbox', { name: '4-persoons' })).toBeChecked();
    expect(screen.getByLabelText('Gekoppelde hadj-reis')).toHaveValue(TRIP_A.id);
    mocks.request.mockRejectedValueOnce(
      new HajjSeasonApiError(422, 'Geen hadj-reis.', { tripId: ['Geen hadj-reis.'] }),
    );

    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(await screen.findByText('Geen hadj-reis.')).toBeInTheDocument();
    expect(sent('PATCH')[0][0]).toBe(`${URL}/p1`);
  });

  it('closes without saving on cancel', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click((await rowOf('Comfort')).getByRole('button', { name: 'Bewerken' }));
    await user.click(screen.getByRole('button', { name: 'Annuleren' }));

    expect(screen.queryByLabelText('Naam')).not.toBeInTheDocument();
    expect(sent('PATCH')).toEqual([]);
  });
});

describe('loading the packages', () => {
  it('says so when they cannot be loaded', async () => {
    mocks.request.mockRejectedValue(new HajjSeasonApiError(500));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'De pakketten konden niet worden geladen.',
    );
  });

  it('is not found for a season of another organisation', () => {
    mocks.season.mockReturnValue({ data: undefined, error: new HajjSeasonApiError(404) });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderPage()).toThrow('NEXT_NOT_FOUND');
  });
});
