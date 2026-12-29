import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import RoomManagementPage from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page';

/** Card #803: one search box filters the rooms of both hotels of a stay. */

const fixtures = vi.hoisted(() => {
  const room = (id: string, roomNumber: string, firstName: string) => ({
    id,
    room_number: roomNumber,
    room_type: '2-persoons',
    places: 2,
    assignments: [
      {
        id: `assignment-${id}`,
        pilgrim_id: `pilgrim-${id}`,
        pilgrim: { first_name: firstName, last_name: 'Test' },
      },
    ],
    guide_assignments: [],
  });
  return {
    rooms: {
      voco: [room('v1', '101', 'Adam'), room('v2', '102', 'Bilal')],
      addr: [room('a1', '201', 'Yusuf')],
    } as Record<string, unknown[]>,
    accommodations: [
      { id: 'voco', city: 'Mekka', hotel_name: 'VOCO', upgrade_of_id: null },
      { id: 'addr', city: 'Mekka', hotel_name: 'The Address', upgrade_of_id: 'voco' },
    ],
  };
});

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'trip-1', accommodationId: 'voco' }),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management',
  () => {
    const handlers = new Proxy({}, { get: () => vi.fn() });
    const stateOf = (hotelId: string) => ({
      loading: false,
      roomTypeCountsLoaded: true,
      error: null,
      accommodationId: hotelId,
      trip: { status: 'active', accommodations: fixtures.accommodations, pilgrims: [] },
      accommodation: { id: hotelId },
      upgradeStay: null,
      roomTypeCounts: [],
      roomAvailability: fixtures.rooms[hotelId],
      unassignedPilgrims: [],
      unassignedPilgrimsWithReasons: [],
      searchQuery: '',
      editingAvailability: false,
      roomTypes: [],
      availableAccommodations: [],
      selectedSourceAccommodation: '',
    });
    return {
      MINIMUM_ROOM_PLACES: 1,
      useRoomManagement: (hotelId?: string) => ({
        state: stateOf(hotelId ?? 'voco'),
        handlers,
      }),
    };
  },
);
vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-occupancy-person-types',
  () => ({
    useOccupancyPersonTypes: () => ({ personTypes: [], personTypeLabelByPilgrimId: new Map() }),
  }),
);
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function renderPage() {
  const Intl = wrapper;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Intl>
        <RoomManagementPage />
      </Intl>
    </QueryClientProvider>,
  );
}

function search(query: string) {
  renderPage();
  fireEvent.change(screen.getByPlaceholderText('Zoeken'), { target: { value: query } });
}

function roomsOf(hotelName: string) {
  return within(screen.getByRole('region', { name: hotelName }))
    .queryAllByRole('group')
    .map((room) => room.getAttribute('aria-label'));
}

describe('search on the page of a stay', () => {
  it('has one search box for both hotels', () => {
    renderPage();

    expect(screen.getAllByPlaceholderText('Zoeken')).toHaveLength(1);
  });

  it('filters both columns on the name of an occupant', () => {
    search('yusuf');

    expect(roomsOf('The Address')).toEqual(['201']);
    expect(roomsOf('VOCO')).toEqual([]);
    expect(
      within(screen.getByRole('region', { name: 'VOCO' })).getByText(/Geen kamers gevonden/),
    ).toBeInTheDocument();
  });

  it('filters on the room number', () => {
    search('102');

    expect(roomsOf('VOCO')).toEqual(['102']);
    expect(roomsOf('The Address')).toEqual([]);
  });
});
