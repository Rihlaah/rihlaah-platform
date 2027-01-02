import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import NieuweReisPage from '@/app/dashboard/organisator/reizen/nieuw/page';

// Card #854: the night of arrival counts as the first hotel night.

const mocks = vi.hoisted(() => ({
  settings: { value: null as unknown },
  createAccommodation: vi.fn(),
  draft: { value: null as unknown },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/database', () => ({
  newTripService: {
    getCopyableTrips: vi.fn(() => Promise.resolve([])),
    saveRoomTypes: vi.fn(() => Promise.resolve()),
  },
  guideService: { getByOrganizationId: vi.fn(() => Promise.resolve([])) },
  tripSettingsService: {
    findByOrganizationId: vi.fn(() => Promise.resolve(mocks.settings.value)),
  },
  tripService: {
    createFlight: vi.fn(() => Promise.resolve({})),
    createAccommodation: mocks.createAccommodation,
    createTransport: vi.fn(() => Promise.resolve({})),
  },
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
// Restores `draft` once, the way the guard does after signing in again.
vi.mock('@/hooks/useSessionGuard', async () => {
  const { useEffect } = await import('react');
  return {
    useSessionGuard: ({ restore }: { restore: (values: unknown) => void }) => {
      useEffect(() => {
        restore(mocks.draft.value);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return { ensureSession: () => Promise.resolve(true), handleSessionExpired: vi.fn() };
    },
  };
});
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { id: 'user-1', organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useTrips', () => ({
  useCreateTrip: () => ({ mutateAsync: vi.fn(() => Promise.resolve({ id: 'trip-1' })) }),
}));
vi.mock('@/hooks/queries/useReferenceData', () => ({
  useActiveCities: () => ({ data: [], isPending: false }),
  useActiveAccommodations: () => ({ data: [], isPending: false }),
  useActiveAirlines: () => ({ data: [], isPending: false }),
  useActiveAirports: () => ({ data: [], isPending: false }),
}));

const FLIGHT = {
  flight_type: 'Direct',
  flight_number: 'SV100',
  departure_airport_id: 'airport-1',
  arrival_airport_id: 'airport-2',
  airline_id: 'airline-1',
  departure_airport: 'AMS',
  airline: 'Saudia',
  arrival_airport: 'JED',
};

const stay = (city: string, nights: number) => ({
  city,
  hotel_name: `Hotel ${city}`,
  check_in_date: '',
  check_out_date: '',
  check_in_time: '',
  check_out_time: '',
  nights,
});

// Lands on 2 May at 04:00, four nights in Medina and five in Mekka.
const DRAFT = {
  trip_type: 'umrah',
  trip_name: 'Umrah mei',
  start_date: '2099-05-02',
  end_date: '2099-05-11',
  lead_guide_id: '',
  city_count: 2,
  cities: [stay('Medina', 4), stay('Mekka', 5)],
  heenvlucht: [{ ...FLIGHT, flight_date: '', departure_time: '00:30', arrival_time: '04:00' }],
  terugvlucht: [{ ...FLIGHT, flight_date: '', departure_time: '01:00', arrival_time: '07:00' }],
  transport: [],
  transportModes: [{ mode: 'bus', busDepartureTime: '20:00' }],
  arrivalTransferTime: '',
  arrivalTransferOverride: false,
  departureTransferTime: '',
  departureTransferOverride: false,
};

beforeEach(() => {
  window.localStorage.clear();
  mocks.settings.value = null;
  mocks.draft.value = DRAFT;
  mocks.createAccommodation.mockReset().mockResolvedValue({ id: 'stay-1' });
});

const NEXT_STEPS = ['Verder naar verblijf', 'Verder naar kamertypes', 'Verder naar reisschema'];

async function openStep(step: 'stays' | 'schedule') {
  const wrapper = await intlWrapper('nl');
  const client = new QueryClient();
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <NieuweReisPage />
    </QueryClientProvider>,
    { wrapper },
  );
  await screen.findByRole('heading', { name: 'Heenreis' });
  for (const name of NEXT_STEPS.slice(0, step === 'stays' ? 1 : undefined)) {
    await user.click(screen.getByRole('button', { name }));
  }
  return user;
}

const openSchedule = () => openStep('schedule');

/** The rows of one day of the schedule. */
function daySchedule(day: string): string {
  const heading = screen.queryByRole('heading', { name: day });
  return heading?.parentElement?.textContent ?? '';
}

const savedStay = (city: string) =>
  mocks.createAccommodation.mock.calls.map((call) => call[1]).find((saved) => saved.city === city);

async function createTrip(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Reis aanmaken' }));
  await waitFor(() => expect(mocks.createAccommodation).toHaveBeenCalledTimes(2));
}

describe('first hotel night of a new trip', () => {
  it('is saved on every stay, with 12:00 for an organization without settings', async () => {
    const user = await openSchedule();

    await waitFor(() => expect(daySchedule('wo 6 mei')).toContain('Inchecken bij Hotel Mekka'));
    await createTrip(user);

    expect(savedStay('Medina')).toMatchObject({
      first_night_date: '2099-05-01',
      check_in_date: '2099-05-02',
      check_out_date: '2099-05-05',
    });
    expect(savedStay('Mekka')).toMatchObject({
      first_night_date: '2099-05-05',
      check_in_date: '2099-05-06',
    });
  });

  it('follows the limit of the organization', async () => {
    mocks.settings.value = { first_night_cutoff_time: '03:00:00' };
    const user = await openSchedule();

    await waitFor(() => expect(daySchedule('do 7 mei')).toContain('Inchecken bij Hotel Mekka'));
    await createTrip(user);

    expect(savedStay('Medina')).toMatchObject({ first_night_date: '2099-05-02' });
  });
});

const city = (name: string) => within(screen.getByRole('region', { name }));

describe('the night before the landing on the stay step', () => {
  const nightBefore = () =>
    screen.getByRole('checkbox', {
      name: 'De groep landt om 04:00. Tel de nacht ervoor mee als hotelnacht.',
    });

  it('is counted for a landing before the limit', async () => {
    await openStep('stays');

    expect(nightBefore()).toBeChecked();
    expect(screen.getByText('9 nachten te verdelen')).toBeInTheDocument();
    expect(city('Medina').getByText('vr 1 mei tot di 5 mei')).toBeInTheDocument();
  });

  it('is not counted for a landing after the limit of the organization', async () => {
    mocks.settings.value = { first_night_cutoff_time: '03:00:00' };
    await openStep('stays');

    await waitFor(() => expect(nightBefore()).not.toBeChecked());
    expect(screen.getByText('8 nachten te verdelen')).toBeInTheDocument();
  });

  it('says when a later city starts a night before the guests arrive there', async () => {
    await openStep('stays');

    expect(
      city('Mekka').getByText(
        'De eerste nacht is di 5 mei, ook al komt de groep pas op wo 6 mei aan.',
      ),
    ).toBeInTheDocument();
  });

  it('can be left out by the organizer, which moves every stay', async () => {
    const user = await openStep('stays');

    await user.click(nightBefore());

    expect(screen.getByText('8 nachten te verdelen')).toBeInTheDocument();
    expect(screen.getByText('1 nacht te veel')).toBeInTheDocument();
    for (const name of NEXT_STEPS.slice(1)) {
      await user.click(screen.getByRole('button', { name }));
    }
    await createTrip(user);
    expect(savedStay('Medina')).toMatchObject({ first_night_date: '2099-05-02' });
  });

  it('takes the proposal over again when it is checked again', async () => {
    const user = await openStep('stays');
    await user.click(nightBefore());

    await user.click(nightBefore());

    expect(nightBefore()).toBeChecked();
    expect(city('Medina').getByText('vr 1 mei tot di 5 mei')).toBeInTheDocument();
  });
});

// Card #855: nine nights fit this trip, from 1 May to the check-out on 10 May.
describe('nights that do not match the return flight', () => {
  const WARNING = /nacht(en)? (niet toegewezen|te veel)/;

  async function changeMekka(user: ReturnType<typeof userEvent.setup>, difference: number) {
    const name = difference < 0 ? 'Een nacht minder in Mekka' : 'Een nacht meer in Mekka';
    for (let night = 0; night < Math.abs(difference); night += 1) {
      await user.click(screen.getByRole('button', { name }));
    }
  }

  it('are not mentioned while they match', async () => {
    const user = await openStep('stays');
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    expect(screen.getByText('Alles verdeeld')).toBeInTheDocument();

    for (const name of NEXT_STEPS.slice(1)) {
      await user.click(screen.getByRole('button', { name }));
    }

    await waitFor(() => expect(daySchedule('wo 6 mei')).toContain('Inchecken'));
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });

  it('are counted on the stay step while they are entered', async () => {
    const user = await openStep('stays');

    await changeMekka(user, -1);
    expect(screen.getByText('1 nacht niet toegewezen')).toBeInTheDocument();
    expect(screen.queryByText('Alles verdeeld')).not.toBeInTheDocument();
    await changeMekka(user, -2);
    expect(screen.getByText('3 nachten niet toegewezen')).toBeInTheDocument();
    await changeMekka(user, 5);
    expect(screen.getByText('2 nachten te veel')).toBeInTheDocument();
    await changeMekka(user, -2);
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });

  it('stay on the schedule without blocking the trip', async () => {
    const user = await openStep('stays');
    await changeMekka(user, -1);

    for (const name of NEXT_STEPS.slice(1)) {
      await user.click(screen.getByRole('button', { name }));
    }
    expect(screen.getByText('1 nacht niet toegewezen')).toBeInTheDocument();
    await createTrip(user);

    expect(savedStay('Mekka')).toMatchObject({ check_out_date: '2099-05-09' });
  });
});
