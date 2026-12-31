import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import HajjPackagesPage from '@/components/hajj/packages/HajjPackagesPage';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjOverviewEditorRecord } from '@/lib/services/hajj-overview-editor/overview-editor-types';
import type { HajjPackage } from '@/lib/services/hajj-packages/hajj-package-types';

// The hotels, flights and prices of one package, edited from the packages of a season.

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('next/navigation', () => ({ notFound: vi.fn() }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useHajjSeasons', () => ({
  useHajjSeason: () => ({ data: { name: 'Hadj mei 2027' }, error: null }),
}));
vi.mock('@/lib/repositories/hajj-season-admin-client', () => ({
  requestHajjSeasons: mocks.request,
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => 'org-1',
}));
vi.mock('@/hooks/queries/useReferenceData', () => {
  const list = (data: unknown[]) => () => ({ data, isError: false });
  return {
    useActiveCities: list([
      { id: 'medina', name: 'Medina' },
      { id: 'mekka', name: 'Mekka' },
    ]),
    useActiveAccommodations: list([
      { id: 'a0000000-0000-4000-8000-000000000001', name: 'Novotel Madinah', city_id: 'medina' },
      { id: 'a0000000-0000-4000-8000-000000000002', name: 'Voco Makkah', city_id: 'mekka' },
    ]),
    useActiveAirports: list([
      { id: 'b0000000-0000-4000-8000-000000000001', city: 'Amsterdam', name: 'Schiphol' },
      { id: 'b0000000-0000-4000-8000-000000000002', city: 'Medina', name: 'Prince Mohammad' },
    ]),
    useActiveAirlines: list([{ id: 'c0000000-0000-4000-8000-000000000001', name: 'Emirates' }]),
  };
});

const HOTEL = 'a0000000-0000-4000-8000-000000000001';
const AMSTERDAM = 'b0000000-0000-4000-8000-000000000001';
const EMIRATES = 'c0000000-0000-4000-8000-000000000001';
const PACKAGES_URL = '/api/organizer/hajj/seasons/s1/packages';
const OVERVIEW_URL = `${PACKAGES_URL}/p1/overview`;
const OPEN = 'Hotels, vluchten en prijzen';

const PACKAGE: HajjPackage = {
  id: 'p1',
  name: 'Pakket 201',
  nusukPackageName: null,
  category: 'Premium',
  roomTypes: ['2-persoons', '4-persoons'],
  tripId: null,
  trip: null,
  sortOrder: 1,
  isActive: true,
  registrationCount: 0,
};

const NO_LEG = {
  departureAirportId: null,
  departureAirportLabel: null,
  arrivalAirportId: null,
  arrivalAirportLabel: null,
  departureTime: null,
  arrivalTime: null,
  arrivalDayOffset: 0,
};

const RECORD: HajjOverviewEditorRecord = {
  startDate: '2027-05-05',
  endDate: '2027-05-23',
  stays: [
    {
      accommodationId: HOTEL,
      hotelName: 'Novotel Madinah',
      cityId: 'medina',
      cityName: 'Medina',
      checkInDate: '2027-05-05',
      checkOutDate: '2027-05-09',
    },
  ],
  flights: [
    {
      airlineId: EMIRATES,
      airlineName: 'Emirates',
      flightPrice: 6208,
      note: null,
      outbound: {
        ...NO_LEG,
        departureAirportId: AMSTERDAM,
        departureAirportLabel: 'Amsterdam - Schiphol',
        departureTime: '15:25',
        arrivalDayOffset: 1,
      },
      return: NO_LEG,
      prices: { '2-persoons': 52936.62, '4-persoons': 37903.18 },
    },
  ],
};

interface Answers {
  overview?: () => Promise<unknown>;
  save?: () => Promise<unknown>;
}

function answer({ overview, save }: Answers = {}) {
  mocks.request.mockImplementation(async (url: string, options?: { method?: string }) => {
    if (url !== OVERVIEW_URL) {
      return { packages: [PACKAGE], trips: [] };
    }
    const read = overview ?? (async () => ({ overview: RECORD }));
    const write = save ?? (async () => ({ overview: RECORD }));
    return options?.method ? write() : read();
  });
}

let intl: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  intl = await intlWrapper('nl');
});

beforeEach(() => {
  vi.resetAllMocks();
  answer();
});

async function openEditor() {
  const Intl = intl;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Intl>
        <HajjPackagesPage seasonId="s1" />
      </Intl>
    </QueryClientProvider>,
  );
  await userEvent.click(await screen.findByRole('button', { name: OPEN }));
}

const group = (name: string) => within(screen.getByRole('group', { name }));
const submit = () => userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
const saved = () => mocks.request.mock.calls.filter(([, options]) => options?.method === 'PUT');

describe('the package overview editor', () => {
  it('shows what is stored, with a price field per room type of the package', async () => {
    await openEditor();

    expect(await screen.findByLabelText('Begindatum')).toHaveValue('2027-05-05');
    expect(screen.getByLabelText('Stad')).toHaveValue('medina');
    expect(screen.getByLabelText('Hotel')).toHaveValue(HOTEL);
    expect(screen.getByLabelText('Luchtvaartmaatschappij')).toHaveValue(EMIRATES);
    expect(screen.getByLabelText('Vluchtprijs in SAR (optioneel)')).toHaveValue('6208');
    expect(group('Heenvlucht').getByLabelText('Vertrektijd')).toHaveValue('15:25');
    expect(group('Heenvlucht').getByLabelText('Aankomstdag')).toHaveValue('1');
    const prices = group('Prijs per kamertype (SAR)');
    expect(prices.getByLabelText('4-persoons')).toHaveValue('37903,18');
    expect(prices.getByLabelText('2-persoons')).toHaveValue('52936,62');
    expect(prices.queryByLabelText('3-persoons')).not.toBeInTheDocument();
  });

  it('writes an amount with cents in two decimals', async () => {
    const [flight] = RECORD.flights;
    const priced = { ...flight, flightPrice: 4803.5, prices: { '4-persoons': 41513.2 } };
    answer({ overview: async () => ({ overview: { ...RECORD, flights: [priced] } }) });

    await openEditor();

    const price = await screen.findByLabelText('Vluchtprijs in SAR (optioneel)');
    expect(price).toHaveValue('4803,50');
    expect(screen.getByLabelText('4-persoons')).toHaveValue('41513,20');
  });

  it('saves the whole overview in one call and closes', async () => {
    await openEditor();
    const price = await screen.findByLabelText('4-persoons');
    await userEvent.clear(price);
    await userEvent.type(price, '38.000,50');

    await submit();

    await waitFor(() => expect(screen.queryByLabelText('Begindatum')).not.toBeInTheDocument());
    expect(saved()).toEqual([
      [
        OVERVIEW_URL,
        {
          method: 'PUT',
          body: expect.objectContaining({
            stays: [
              { accommodationId: HOTEL, checkInDate: '2027-05-05', checkOutDate: '2027-05-09' },
            ],
            flights: [
              expect.objectContaining({
                airlineId: EMIRATES,
                prices: { '2-persoons': '52936,62', '4-persoons': '38.000,50' },
              }),
            ],
          }),
        },
      ],
    ]);
  });

  it('shows a mistake next to its field and sends nothing', async () => {
    await openEditor();
    const price = await screen.findByLabelText('4-persoons');
    await userEvent.clear(price);
    await userEvent.type(price, 'veel');

    await submit();

    expect(screen.getByText('Vul een bedrag in, bijvoorbeeld 36.503,74.')).toBeInTheDocument();
    expect(price).toHaveAttribute('aria-invalid', 'true');
    expect(saved()).toEqual([]);
  });

  it('offers the hotels of the chosen city to a new stay', async () => {
    await openEditor();
    await userEvent.click(await screen.findByRole('button', { name: 'Hotel toevoegen' }));
    const city = screen.getAllByLabelText('Stad')[1];
    const hotel = screen.getAllByLabelText('Hotel')[1];

    await userEvent.selectOptions(city, 'mekka');

    expect(within(hotel).getByRole('option', { name: 'Voco Makkah' })).toBeInTheDocument();
    expect(within(hotel).queryByRole('option', { name: 'Novotel Madinah' })).toBeNull();
  });

  it('clears the hotel when the city changes', async () => {
    await openEditor();

    await userEvent.selectOptions(await screen.findByLabelText('Stad'), 'mekka');

    expect(screen.getByLabelText('Hotel')).toHaveValue('');
  });

  it('adds a flight option with its own prices', async () => {
    await openEditor();

    await userEvent.click(await screen.findByRole('button', { name: 'Vluchtoptie toevoegen' }));

    expect(screen.getAllByLabelText('Luchtvaartmaatschappij')).toHaveLength(2);
    expect(screen.getAllByLabelText('4-persoons')).toHaveLength(2);
  });

  it('shows what the server refused and keeps the form', async () => {
    const message = 'Een gekozen hotel bestaat niet meer. Kies een ander hotel.';
    answer({
      save: async () => {
        throw new HajjSeasonApiError(422, message, { stays: [message] });
      },
    });
    await openEditor();
    await screen.findByLabelText('Begindatum');

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Begindatum')).toBeInTheDocument();
  });

  it('keeps the package list working when the overview cannot be loaded', async () => {
    answer({
      overview: async () => {
        throw new HajjSeasonApiError(500);
      },
    });
    await openEditor();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'De hotels en vluchten van dit pakket konden niet worden geladen.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
    await userEvent.click(screen.getByRole('button', { name: 'Bewerken' }));

    expect(screen.getByRole('heading', { name: 'Pakket bewerken' })).toBeInTheDocument();
  });
});
