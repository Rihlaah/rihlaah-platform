import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';
import {
  AIRLINES,
  AIRPORTS,
  CITIES,
  EARLIER_TRIP,
  HOTELS,
  KNOWN_FLIGHTS,
} from './trip-wizard-world';

import NieuweReisPage from '@/app/dashboard/organisator/reizen/nieuw/page';

// Card #853: the whole way from the start screen to the created trip, with the flights, hotels and
// prices of the design.

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  lookup: vi.fn(),
  createTrip: vi.fn(),
  createFlight: vi.fn(),
  createAccommodation: vi.fn(),
  createUpgradeHotel: vi.fn(),
  createTransport: vi.fn(),
  saveRoomTypes: vi.fn(),
  getCopyableTrips: vi.fn(),
  getWithDetails: vi.fn(),
  sessionExpired: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/lib/actions/flight-lookup', () => ({ lookupFlightAction: mocks.lookup }));
vi.mock('@/lib/database', () => ({
  guideService: { getByOrganizationId: vi.fn(() => Promise.resolve([])) },
  tripSettingsService: { findByOrganizationId: vi.fn(() => Promise.resolve(null)) },
  roomTypeCountsService: {
    getByAccommodationId: vi.fn(() =>
      Promise.resolve([{ room_type: '2-persoons', places: 2, count: 0, price_per_person: 1800 }]),
    ),
  },
  newTripService: { getCopyableTrips: mocks.getCopyableTrips, saveRoomTypes: mocks.saveRoomTypes },
  tripService: {
    getWithDetails: mocks.getWithDetails,
    createFlight: mocks.createFlight,
    createAccommodation: mocks.createAccommodation,
    createUpgradeHotel: mocks.createUpgradeHotel,
    createTransport: mocks.createTransport,
  },
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useHajjModuleEnabled', () => ({ useHajjModuleEnabled: () => false }));
vi.mock('@/hooks/useSessionGuard', () => ({
  useSessionGuard: () => ({
    ensureSession: () => Promise.resolve(true),
    handleSessionExpired: mocks.sessionExpired,
  }),
}));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { id: 'user-1', organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useTrips', () => ({
  useCreateTrip: () => ({ mutateAsync: mocks.createTrip }),
}));
vi.mock('@/hooks/queries/useReferenceData', () => ({
  useActiveCities: () => ({ data: CITIES, isPending: false }),
  useActiveAccommodations: () => ({ data: HOTELS, isPending: false }),
  useActiveAirlines: () => ({ data: AIRLINES, isLoading: false }),
  useActiveAirports: () => ({ data: AIRPORTS, isLoading: false }),
}));

beforeEach(() => {
  window.localStorage.clear();
  vi.resetAllMocks();
  mocks.lookup.mockImplementation(async ({ flightNumber }: { flightNumber: string }) => {
    const data = KNOWN_FLIGHTS[flightNumber];
    return data ? { ok: true, data } : { ok: false, statusCode: 404 };
  });
  mocks.getCopyableTrips.mockResolvedValue([
    {
      id: 'trip-old',
      trip_name: EARLIER_TRIP.trip_name,
      cities: ['Medina', 'Mekka'],
      flightCount: 3,
    },
  ]);
  mocks.getWithDetails.mockResolvedValue(EARLIER_TRIP);
  mocks.createTrip.mockResolvedValue({ id: 'trip-1' });
  mocks.createFlight.mockResolvedValue({});
  mocks.createTransport.mockResolvedValue({});
  mocks.saveRoomTypes.mockResolvedValue(undefined);
  mocks.createUpgradeHotel.mockResolvedValue('upgrade-1');
  mocks.createAccommodation.mockImplementation(async (_tripId: string, saved: { city: string }) => {
    return { id: `stay-${saved.city}` };
  });
});

type User = ReturnType<typeof userEvent.setup>;

async function openPage(): Promise<User> {
  const wrapper = await intlWrapper('nl');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NieuweReisPage />
    </QueryClientProvider>,
    { wrapper },
  );
  await screen.findByRole('heading', { name: 'Nieuwe reis aanmaken' });
  return userEvent.setup();
}

const press = (user: User, name: string | RegExp) =>
  user.click(screen.getByRole('button', { name }));
const region = (name: string) => within(screen.getByRole('region', { name }));

async function enterJourney(user: User, name: string, [date, numbers]: [string, string]) {
  const journey = region(name);
  fireEvent.change(journey.getByLabelText('Vertrekdatum'), { target: { value: date } });
  const field = journey.getByLabelText(/^Vluchtnummers/);
  await user.clear(field);
  await user.type(field, numbers);
  await user.click(journey.getByRole('button', { name: /ophalen/i }));
}

async function enterFlights(user: User) {
  await press(user, 'Leeg beginnen');
  await enterJourney(user, 'Heenreis', ['2099-01-16', 'SV200, SV1420']);
  await region('Heenreis').findByText('SV1420');
  await enterJourney(user, 'Terugreis', ['2099-01-24', 'SV215']);
  await region('Terugreis').findByText('SV215');
}

async function enterStay(user: User, title: string, stay: { city: string; hotel: string }) {
  await user.selectOptions(region(title).getByLabelText('Stad'), stay.city);
  await user.selectOptions(region(stay.city).getByLabelText('Hotel'), stay.hotel);
  for (let night = 0; night < 4; night += 1) {
    await press(user, `Een nacht meer in ${stay.city}`);
  }
}

async function enterStays(user: User) {
  await press(user, 'Verder naar verblijf');
  const cityCards = () => screen.queryAllByRole('region', { name: /^Stad \d$/ });
  while (cityCards().length < 2) {
    await press(user, '+ Stad toevoegen');
  }
  await enterStay(user, 'Stad 1', { city: 'Medina', hotel: 'Jayden Hotel' });
  await enterStay(user, 'Stad 2', { city: 'Mekka', hotel: 'Address Jabal Omar' });
  await user.click(screen.getByRole('radio', { name: 'Bus' }));
}

async function enterUpToSchedule(user: User) {
  await enterFlights(user);
  await enterStays(user);
  await press(user, 'Verder naar kamertypes');
  await user.type(
    screen.getByRole('textbox', { name: 'Prijs per persoon, 2-persoonskamer' }),
    '1950',
  );
  await press(user, 'Verder naar reisschema');
}

describe('step 1, the flights', () => {
  it('fills the flights, the layover and the name from the numbers', async () => {
    const user = await openPage();

    await enterFlights(user);

    const outbound = region('Heenreis');
    expect(outbound.getByText('Overstap in Jeddah: 2 uur en 15 minuten')).toBeInTheDocument();
    expect(mocks.lookup).toHaveBeenCalledWith({
      flightNumber: 'SV1420',
      date: '2099-01-17',
      direction: 'heen',
    });
    expect(screen.getByLabelText('Reisnaam')).toHaveValue('16 t/m 24 januari (Saudia)');
    expect(outbound.getByRole('button', { name: 'Opnieuw ophalen' })).toBeInTheDocument();
  });

  it('moves the trip along with another departure date', async () => {
    const user = await openPage();
    await enterFlights(user);

    fireEvent.change(region('Terugreis').getByLabelText('Vertrekdatum'), {
      target: { value: '2099-01-25' },
    });

    expect(screen.getByLabelText('Reisnaam')).toHaveValue('16 t/m 25 januari (Saudia)');
  });

  it('keeps a typed name and proposes one again when it is emptied', async () => {
    const user = await openPage();
    await enterFlights(user);
    const name = screen.getByLabelText('Reisnaam');

    await user.clear(name);
    await user.type(name, 'Umrah voorjaar');
    await user.tab();
    expect(name).toHaveValue('Umrah voorjaar');

    await user.clear(name);
    await user.tab();
    expect(name).toHaveValue('16 t/m 24 januari (Saudia)');
  });

  it('lets the organizer fill in a flight that was not found', async () => {
    const user = await openPage();
    await press(user, 'Leeg beginnen');

    await enterJourney(user, 'Heenreis', ['2099-01-16', 'XX999']);

    const outbound = region('Heenreis');
    expect(await outbound.findByRole('alert')).toHaveTextContent('Vlucht XX999 is niet gevonden.');
    await user.selectOptions(outbound.getByLabelText('Luchthaven van vertrek'), 'ams');
    await user.selectOptions(outbound.getByLabelText('Luchthaven van aankomst'), 'jed');
    await user.selectOptions(outbound.getByLabelText('Maatschappij'), 'sv');
    fireEvent.change(outbound.getByLabelText('Vertrektijd'), { target: { value: '10:00' } });
    expect(outbound.getByText('Nog niet compleet')).toBeInTheDocument();
    fireEvent.change(outbound.getByLabelText('Aankomsttijd'), { target: { value: '18:00' } });
    expect(outbound.queryByText('Nog niet compleet')).not.toBeInTheDocument();
  });

  it('says so when the lookup itself is down', async () => {
    mocks.lookup.mockRejectedValue(new Error('network'));
    const user = await openPage();
    await press(user, 'Leeg beginnen');

    await enterJourney(user, 'Heenreis', ['2099-01-16', 'SV200']);

    expect(await region('Heenreis').findByRole('alert')).toHaveTextContent(
      'De vluchtgegevens konden niet worden opgehaald.',
    );
  });

  it('asks to sign in again when the session ended', async () => {
    mocks.lookup.mockResolvedValue({ ok: false, statusCode: 401 });
    const user = await openPage();
    await press(user, 'Leeg beginnen');

    await enterJourney(user, 'Heenreis', ['2099-01-16', 'SV200']);

    await waitFor(() => expect(mocks.sessionExpired).toHaveBeenCalledTimes(1));
  });

  it('does not go on with numbers that were not looked up', async () => {
    const user = await openPage();
    await enterFlights(user);
    await user.type(region('Heenreis').getByLabelText(/^Vluchtnummers/), ', SV1');

    await press(user, 'Verder naar verblijf');

    expect(screen.getByRole('alert')).toHaveTextContent('Haal eerst de vluchten op');
  });
});

describe('steps 2 and 3, the stay and the room types', () => {
  it('asks how the group travels before it goes on', async () => {
    const user = await openPage();
    await enterFlights(user);
    await enterStays(user);
    await press(user, '+ Stad toevoegen');
    const third = region('Stad 3');
    await user.selectOptions(third.getByLabelText('Stad'), 'Medina');
    const [, again] = screen.getAllByRole('region', { name: 'Medina' });
    await user.selectOptions(within(again).getByLabelText('Hotel'), 'Anwar Al Madinah');
    await user.click(within(again).getByRole('button', { name: 'Een nacht meer in Medina' }));

    await press(user, 'Verder naar kamertypes');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Kies hoe de groep tussen de steden reist.',
    );
  });

  it('asks the number of rooms only when the organizer decides it', async () => {
    const user = await openPage();
    await enterFlights(user);
    await enterStays(user);
    await press(user, 'Verder naar kamertypes');
    expect(screen.queryByRole('textbox', { name: /^Aantal kamers/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Ik geef vooraf aantallen op' }));
    await press(user, 'Verder naar reisschema');
    expect(screen.getByRole('alert')).toHaveTextContent('Vul bij elk gekozen kamertype het aantal');

    for (const places of [1, 3, 4]) {
      await user.click(screen.getByRole('checkbox', { name: `${places}-persoonskamer` }));
    }
    await user.type(
      screen.getByRole('textbox', { name: 'Aantal kamers per hotel, 2-persoonskamer' }),
      '12',
    );
    await press(user, 'Verder naar reisschema');
    expect(screen.getByText('12 kamers per hotel')).toBeInTheDocument();
    await press(user, 'Reis aanmaken');

    await waitFor(() => expect(mocks.push).toHaveBeenCalled());
    expect(mocks.createTrip.mock.calls[0][0].formData.room_count_mode).toBe('fixed');
    expect(mocks.saveRoomTypes).toHaveBeenCalledWith('stay-Medina', [
      expect.objectContaining({ places: 2, count: 12 }),
    ]);
  });
});

describe('step 4, the schedule', () => {
  it('shows the trip of the design and creates it', async () => {
    const user = await openPage();
    await enterUpToSchedule(user);

    expect(screen.getByText('Medina, 4 nachten en Mekka, 4 nachten')).toBeInTheDocument();
    expect(screen.getByText('Naar Jayden Hotel').closest('li')).toHaveTextContent('03:40');
    await press(user, 'Reis aanmaken');

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith('/dashboard/organisator/reizen/trip-1'),
    );
    expect(mocks.createTrip.mock.calls[0][0].formData).toMatchObject({
      trip_name: '16 t/m 24 januari (Saudia)',
      start_date: '2099-01-16',
      end_date: '2099-01-24',
    });
    expect(mocks.createFlight).toHaveBeenCalledTimes(3);
    expect(mocks.saveRoomTypes).toHaveBeenCalledWith(
      'stay-Mekka',
      expect.arrayContaining([expect.objectContaining({ places: 2, price_per_person: 1950 })]),
    );
    expect(Object.keys(window.localStorage)).toEqual([]);
  });

  it('changes a time on the spot and lets the check-in follow', async () => {
    const user = await openPage();
    await enterUpToSchedule(user);

    await press(user, 'Wijzig tijd: Van Medina naar Mekka');
    fireEvent.change(screen.getByLabelText('Nieuwe tijd: Van Medina naar Mekka'), {
      target: { value: '12:00' },
    });
    await press(user, 'Opslaan');

    expect(screen.getByText('Van Medina naar Mekka').closest('li')).toHaveTextContent('12:00');
    const checkIn = screen.getByText('Inchecken bij Address Jabal Omar').closest('li');
    expect(checkIn).toHaveTextContent('20:00');
  });
});

describe('creating in parts', () => {
  it('goes on after a failure and never creates the trip twice', async () => {
    mocks.createAccommodation.mockRejectedValueOnce(new Error('Database error: down'));
    const user = await openPage();
    await enterUpToSchedule(user);

    await press(user, 'Reis aanmaken');

    expect(
      await screen.findByText('De reis is aangemaakt, maar nog niet compleet'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Database/)).not.toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Reis aanmaken' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Wijzig tijd/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reis openen en zelf aanvullen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/reizen/trip-1',
    );

    await press(user, 'Verder met opslaan');

    await waitFor(() => expect(mocks.push).toHaveBeenCalled());
    expect(mocks.createTrip).toHaveBeenCalledTimes(1);
    expect(mocks.createFlight).toHaveBeenCalledTimes(3);
  });

  it('still knows the created trip after the page was reloaded', async () => {
    mocks.createAccommodation.mockRejectedValueOnce(new Error('Database error: down'));
    const user = await openPage();
    await enterUpToSchedule(user);
    await press(user, 'Reis aanmaken');
    await screen.findByText('De reis is aangemaakt, maar nog niet compleet');

    cleanup();
    await openPage();
    await press(user, 'Verder met opslaan');

    await waitFor(() => expect(mocks.push).toHaveBeenCalled());
    expect(mocks.createTrip).toHaveBeenCalledTimes(1);
  });
});

describe('the draft', () => {
  it('comes back at its step and is replaced by a fresh start', async () => {
    const user = await openPage();
    await enterFlights(user);
    await press(user, 'Verder naar verblijf');

    cleanup();
    await openPage();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveAccessibleName('Verblijf');

    await press(user, 'Vorige');
    await press(user, 'Vorige');
    expect(screen.getByText('Je hebt nog een concept dat niet af is.')).toBeInTheDocument();
    await press(user, 'Leeg beginnen');
    expect(screen.getByLabelText('Reisnaam')).toHaveValue('');

    cleanup();
    await openPage();
    expect(screen.getByRole('button', { name: 'Leeg beginnen' })).toBeInTheDocument();
    expect(screen.queryByText('Je hebt nog een concept dat niet af is.')).not.toBeInTheDocument();
  });
});

describe('copying an earlier trip', () => {
  async function copyTo(user: User, date: string) {
    await screen.findByRole('radio', { name: /5 t\/m 13 december/ });
    fireEvent.change(screen.getByLabelText('Nieuwe vertrekdatum'), { target: { value: date } });
    await press(user, 'Reis kopiëren');
  }

  it('lists the trips with their cities and flights', async () => {
    await openPage();

    expect(await screen.findByText('Medina en Mekka, 3 vluchten')).toBeInTheDocument();
  });

  it('fills the wizard on the new dates, with empty prices, and creates nothing yet', async () => {
    const user = await openPage();

    await copyTo(user, '2099-01-16');

    expect(await screen.findByLabelText('Reisnaam')).toHaveValue('16 t/m 24 januari (Saudia)');
    expect(region('Terugreis').getByLabelText('Vertrekdatum')).toHaveValue('2099-01-24');
    await press(user, 'Verder naar verblijf');
    expect(region('Mekka').getByLabelText('Hotel')).toHaveValue('Voco Makkah');
    expect(region('Mekka').getByLabelText('Upgradehotel')).toHaveValue('Address Jabal Omar');
    expect(screen.getByText('Alles verdeeld')).toBeInTheDocument();
    await press(user, 'Verder naar kamertypes');
    expect(screen.getByRole('textbox', { name: /^Prijs/ })).toHaveValue('');
    expect(mocks.createTrip).not.toHaveBeenCalled();
  });

  it('asks for the new date first', async () => {
    const user = await openPage();

    await copyTo(user, '');

    expect(screen.getByRole('alert')).toHaveTextContent('Kies een reis en de nieuwe vertrekdatum.');
    expect(mocks.getWithDetails).not.toHaveBeenCalled();
  });

  it('stays on the start screen when the trip cannot be read', async () => {
    mocks.getWithDetails.mockRejectedValue(new Error('down'));
    const user = await openPage();

    await copyTo(user, '2099-01-16');

    expect(await screen.findByRole('alert')).toHaveTextContent('kon niet worden gekopieerd');
  });
});
