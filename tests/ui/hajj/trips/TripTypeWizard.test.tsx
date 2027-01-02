import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import NieuweReisPage from '@/app/dashboard/organisator/reizen/nieuw/page';

// Card #766: the new-trip wizard asks Umrah or Hadj, only for an organisation with the Hajj module.

const mocks = vi.hoisted(() => ({
  hajjEnabled: { value: false },
  draft: { value: null as unknown },
  mutateAsync: vi.fn(),
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/lib/database', () => ({
  newTripService: {
    getCopyableTrips: vi.fn(() => Promise.resolve([])),
    saveRoomTypes: vi.fn(() => Promise.resolve()),
  },
  guideService: { getByOrganizationId: vi.fn(() => Promise.resolve([])) },
  tripService: {
    createFlight: vi.fn(() => Promise.resolve({})),
    createAccommodation: vi.fn(() => Promise.resolve({ id: 'stay-1' })),
    createTransport: vi.fn(() => Promise.resolve({})),
  },
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useHajjModuleEnabled', () => ({
  useHajjModuleEnabled: () => mocks.hajjEnabled.value,
}));
// Restores `draft` once, the way the guard does after signing in again.
vi.mock('@/hooks/useSessionGuard', async () => {
  const { useEffect } = await import('react');
  return {
    useSessionGuard: ({ restore }: { restore: (values: unknown) => void }) => {
      useEffect(() => {
        if (mocks.draft.value) {
          restore(mocks.draft.value);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return { ensureSession: () => Promise.resolve(true), handleSessionExpired: vi.fn() };
    },
  };
});
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { id: 'user-1', organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useSettings', async () => {
  const { DEFAULT_TRIP_SCHEDULE_SETTINGS: schedule } =
    await import('@/lib/utils/trip-schedule-settings');
  return { useNewTripSettings: () => ({ schedule, roomCountMode: 'from_bookings' }) };
});
vi.mock('@/hooks/queries/useTrips', () => ({
  useCreateTrip: () => ({ mutateAsync: mocks.mutateAsync }),
}));
vi.mock('@/hooks/queries/useReferenceData', () => ({
  useActiveCities: () => ({ data: [], isPending: false }),
  useActiveAccommodations: () => ({ data: [], isPending: false }),
  useActiveAirlines: () => ({ data: [], isPending: false }),
  useActiveAirports: () => ({ data: [], isPending: false }),
}));

beforeEach(() => {
  window.localStorage.clear();
  mocks.hajjEnabled.value = false;
  mocks.draft.value = null;
  mocks.mutateAsync.mockReset().mockResolvedValue({ id: 'trip-1' });
  mocks.push.mockReset();
  window.history.pushState({}, '', '/dashboard/organisator/reizen/nieuw');
});

const NEXT_STEPS = ['Verder naar verblijf', 'Verder naar kamertypes', 'Verder naar reisschema'];

/** Opens step 1: an empty trip, or the draft of this test. */
async function renderWizard() {
  const wrapper = await intlWrapper('nl');
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NieuweReisPage />
    </QueryClientProvider>,
    { wrapper },
  );
  await screen.findByRole('heading', { name: 'Nieuwe reis aanmaken' });
  if (!mocks.draft.value) {
    await userEvent.setup().click(screen.getByRole('button', { name: 'Leeg beginnen' }));
  }
  await screen.findByRole('heading', { name: 'Heenreis' });
}

async function createTrip(user: ReturnType<typeof userEvent.setup>) {
  for (const name of [...NEXT_STEPS, 'Reis aanmaken']) {
    await user.click(screen.getByRole('button', { name }));
  }
  await waitFor(() => expect(mocks.mutateAsync).toHaveBeenCalledTimes(1));
}

const radio = (name: string) => screen.getByRole('radio', { name });

describe('trip type choice (card #766)', () => {
  it('is not offered without the Hajj module', async () => {
    await renderWizard();

    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText('Soort reis')).not.toBeInTheDocument();
  });

  it('offers Umrah, preselected, and Hadj with the module on', async () => {
    mocks.hajjEnabled.value = true;

    await renderWizard();

    expect(radio('Umrah')).toBeChecked();
    expect(radio('Hadj')).not.toBeChecked();
    expect(
      screen.getByText('Dit kan na het aanmaken niet meer worden gewijzigd.'),
    ).toBeInTheDocument();

    await userEvent.setup().click(radio('Hadj'));

    expect(radio('Hadj')).toBeChecked();
    expect(radio('Umrah')).not.toBeChecked();
  });

  it('preselects Hadj when the Hadj section opened the wizard', async () => {
    mocks.hajjEnabled.value = true;
    window.history.pushState({}, '', '/dashboard/organisator/reizen/nieuw?type=hajj');

    await renderWizard();

    await waitFor(() => expect(radio('Hadj')).toBeChecked());
  });
});

const FLIGHT = {
  flight_type: 'Direct',
  flight_number: 'SV100',
  departure_airport_id: 'airport-1',
  arrival_airport_id: 'airport-2',
  airline_id: 'airline-1',
  departure_airport: 'AMS',
  airline: 'Saudia',
  departure_time: '10:00',
  arrival_airport: 'JED',
  arrival_time: '18:00',
  flight_date: '',
};

function completeDraft(tripType: 'umrah' | 'hajj') {
  return {
    trip_type: tripType,
    trip_name: 'Hadj 2099',
    start_date: '2099-05-01',
    end_date: '2099-05-21',
    lead_guide_id: '',
    city_count: 1,
    cities: [
      {
        city: 'Mekka',
        hotel_name: 'Hotel',
        check_in_date: '2099-05-01',
        check_out_date: '2099-05-21',
        check_in_time: '',
        check_out_time: '',
        nights: 20,
      },
    ],
    heenvlucht: [FLIGHT],
    terugvlucht: [FLIGHT],
    transport: [],
    transportModes: [],
    arrivalTransferTime: '',
    arrivalTransferOverride: false,
    departureTransferTime: '',
    departureTransferOverride: false,
  };
}

describe('trip type sent on creation (card #766)', () => {
  it.each(['umrah', 'hajj'] as const)('sends %s', async (tripType) => {
    mocks.hajjEnabled.value = true;
    mocks.draft.value = completeDraft(tripType);
    const user = userEvent.setup();

    await renderWizard();
    await createTrip(user);

    expect(mocks.mutateAsync.mock.calls[0]?.[0].formData.type).toBe(tripType);
  });
});

describe('prices of the room types (card #853)', () => {
  const PRICE = { name: /^Prijs per persoon/ };

  it.each([
    ['umrah', 4],
    ['hajj', 0],
  ] as const)('asks them for an %s trip: %i', async (tripType, count) => {
    mocks.hajjEnabled.value = true;
    mocks.draft.value = completeDraft(tripType);
    const user = await goToStays();

    await user.click(screen.getByRole('button', { name: NEXT_STEPS[1] }));

    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
    expect(screen.queryAllByRole('textbox', PRICE)).toHaveLength(count);
  });
});

// Card #766: an upgrade hotel is a paid booking extra, so the wizard offers none for a Hajj trip.
const ADD_UPGRADE = '+ Upgradehotel';

async function goToStays() {
  const user = userEvent.setup();
  await renderWizard();
  await user.click(screen.getByRole('button', { name: NEXT_STEPS[0] }));
  return user;
}

describe('upgrade hotels in the new-trip wizard', () => {
  it('offers one for an Umrah stay', async () => {
    mocks.draft.value = completeDraft('umrah');

    await goToStays();

    expect(screen.getByRole('button', { name: ADD_UPGRADE })).toBeInTheDocument();
  });

  it('offers none for a Hajj stay', async () => {
    mocks.hajjEnabled.value = true;
    mocks.draft.value = completeDraft('hajj');

    await goToStays();

    expect(screen.queryByRole('button', { name: ADD_UPGRADE })).not.toBeInTheDocument();
  });

  it('drops an upgrade hotel chosen before the trip became a Hajj trip', async () => {
    mocks.hajjEnabled.value = true;
    const draft = completeDraft('umrah');
    mocks.draft.value = {
      ...draft,
      cities: [{ ...draft.cities[0], upgrade_hotel_name: '' }],
    };
    const user = userEvent.setup();

    await renderWizard();
    await user.click(radio('Hadj'));
    await createTrip(user);
  });
});
