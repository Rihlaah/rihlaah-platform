import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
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
  mocks.settings.value = null;
  mocks.draft.value = DRAFT;
  mocks.createAccommodation.mockReset().mockResolvedValue({ id: 'stay-1' });
});

async function openStep(target: number) {
  const wrapper = await intlWrapper('nl');
  const client = new QueryClient();
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <NieuweReisPage />
    </QueryClientProvider>,
    { wrapper },
  );
  await screen.findByRole('heading', { name: 'Nieuwe reis aanmaken' });
  for (let step = 1; step < target; step += 1) {
    await user.click(screen.getByRole('button', { name: 'Verder' }));
  }
  return user;
}

const openTimeline = () => openStep(5);

const savedStay = (city: string) =>
  mocks.createAccommodation.mock.calls.map((call) => call[1]).find((saved) => saved.city === city);

async function createTrip(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Aanmaken' }));
  await waitFor(() => expect(mocks.createAccommodation).toHaveBeenCalledTimes(2));
}

describe('first hotel night of a new trip', () => {
  it('is saved on every stay, with 12:00 for an organization without settings', async () => {
    const user = await openTimeline();

    await waitFor(() => expect(screen.getByDisplayValue('2099-05-06')).toBeInTheDocument());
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
    const user = await openTimeline();

    await waitFor(() => expect(screen.getByDisplayValue('2099-05-07')).toBeInTheDocument());
    await createTrip(user);

    expect(savedStay('Medina')).toMatchObject({ first_night_date: '2099-05-02' });
  });
});

describe('first hotel night on the wizard timeline', () => {
  const firstNightField = () => screen.getByLabelText('Eerste hotelnacht');

  async function openProposal() {
    const user = await openTimeline();
    await waitFor(() => expect(firstNightField()).toHaveValue('2099-05-01'));
    return user;
  }

  it('shows the proposal with the landing and the limit', async () => {
    await openProposal();

    expect(screen.getByText(/Landing op 2 mei 2099 om 04:00/)).toHaveTextContent('vóór 12:00');
    expect(screen.queryByRole('button', { name: 'Voorstel overnemen' })).not.toBeInTheDocument();
  });

  it('says when a later city starts a night before the guests arrive there', async () => {
    await openProposal();

    expect(screen.getByText(/^Eerste hotelnacht: 5 mei 2099\./)).toBeInTheDocument();
  });

  it('saves a chosen date and offers the proposal next to it', async () => {
    const user = await openProposal();

    fireEvent.change(firstNightField(), { target: { value: '2099-05-02' } });

    expect(screen.getByText(/Het voorstel is 1 mei 2099/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByDisplayValue('2099-05-07')).toBeInTheDocument());
    await createTrip(user);
    expect(savedStay('Medina')).toMatchObject({ first_night_date: '2099-05-02' });
  });

  it('takes the proposal over again', async () => {
    const user = await openProposal();
    fireEvent.change(firstNightField(), { target: { value: '2099-05-02' } });

    await user.click(screen.getByRole('button', { name: 'Voorstel overnemen' }));

    await waitFor(() => expect(firstNightField()).toHaveValue('2099-05-01'));
    expect(screen.queryByRole('button', { name: 'Voorstel overnemen' })).not.toBeInTheDocument();
  });
});

// Card #855: nine nights fit this trip, from 1 May to the check-out on 10 May.
describe('nights that do not match the return flight', () => {
  const WARNING = /nacht(en)? (niet toegewezen|te veel)/;
  const enterMekkaNights = (nights: string) =>
    fireEvent.change(screen.getAllByPlaceholderText('Aantal nachten')[1], {
      target: { value: nights },
    });

  it('are not mentioned while they match', async () => {
    const user = await openStep(4);
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Verder' }));

    await waitFor(() => expect(screen.getByDisplayValue('2099-05-06')).toBeInTheDocument());
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });

  it('are counted on the stays step while they are entered', async () => {
    await openStep(4);

    enterMekkaNights('4');
    expect(screen.getByText('1 nacht niet toegewezen')).toBeInTheDocument();
    enterMekkaNights('2');
    expect(screen.getByText('3 nachten niet toegewezen')).toBeInTheDocument();
    enterMekkaNights('7');
    expect(screen.getByText('2 nachten te veel')).toBeInTheDocument();
    enterMekkaNights('5');
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });

  it('stay on the timeline without blocking the trip', async () => {
    const user = await openStep(4);
    enterMekkaNights('4');

    await user.click(screen.getByRole('button', { name: 'Verder' }));
    expect(screen.getByText('1 nacht niet toegewezen')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByDisplayValue('2099-05-09')).toBeInTheDocument());
    await createTrip(user);

    expect(savedStay('Mekka')).toMatchObject({ check_out_date: '2099-05-09' });
  });

  it('follow the first night chosen on the timeline', async () => {
    await openTimeline();

    fireEvent.change(screen.getByLabelText('Eerste hotelnacht'), {
      target: { value: '2099-05-02' },
    });

    expect(screen.getByText('1 nacht te veel')).toBeInTheDocument();
  });
});
