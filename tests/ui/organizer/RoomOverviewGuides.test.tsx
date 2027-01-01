import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type {
  RoomManagementHandlers,
  RoomManagementState,
} from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management';
import type { Pilgrim, RoomAvailability } from '@/lib/types';

import RoomManagementPage from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

/**
 * Card #680: the kamerindeling screen lists the guides in each room with the Begeleider
 * badge, counts them as beds, and tells the organiser that the automatic assignment leaves
 * rooms with a guide alone.
 */

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-occupancy-person-types',
  () => ({
    useOccupancyPersonTypes: () => ({
      personTypes: [],
      personTypeLabelByPilgrimId: new Map<string, string>(),
    }),
  }),
);

const hook = {
  state: {} as RoomManagementState,
  handlers: {} as RoomManagementHandlers,
};

vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useRoomManagement: () => hook,
  }),
);

const GUIDE = { id: 'g-amina', first_name: 'Amina', last_name: 'Bakker', gender: null };

function room(id: string, roomNumber: string, withGuide: boolean): RoomAvailability {
  return {
    id,
    accommodation_id: 'acc-1',
    room_number: roomNumber,
    room_type: '2-persoons',
    places: 2,
    is_available: true,
    created_at: '',
    updated_at: '',
    assignments: [
      {
        id: `assignment-${id}`,
        room_availability_id: id,
        pilgrim_id: `pilgrim-${id}`,
        assigned_at: '',
        pilgrim: {
          id: `pilgrim-${id}`,
          first_name: 'Ahmed',
          last_name: 'Ali',
          room_type_booked: '2-persoons',
        } as Pilgrim,
      },
    ],
    guide_assignments: withGuide
      ? [{ id: `rga-${id}`, guide_id: GUIDE.id, assigned_at: '', guide: GUIDE }]
      : [],
  };
}

function renderOverview(overrides: Partial<RoomManagementState> = {}) {
  hook.state = {
    user: null,
    trip: {
      status: 'planned',
      accommodations: [{ id: 'acc-1', hotel_name: 'Hotel Haram', city: 'Mekka' }],
      pilgrims: [],
      begeleider: GUIDE,
    },
    accommodation: { id: 'acc-1', hotel_name: 'Hotel Haram', city: 'Mekka' },
    roomTypeCounts: [{ room_type: '2-persoons', count: 2, places: 2 }],
    loading: false,
    roomTypeCountsLoaded: true,
    error: null,
    editingAvailability: false,
    showConfirmationModal: false,
    roomAvailability: [room('r1', '101', true), room('r2', '102', false)],
    unassignedPilgrims: [],
    unassignedPilgrimsWithReasons: [],
    searchQuery: '',
    showRoomAssignmentButton: false,
    showRoomRemovalModal: false,
    pendingRoomChanges: null,
    isSavingAvailability: false,
    isConfirmingRemoval: false,
    showCopyModal: false,
    showCopyConfirmationModal: false,
    availableAccommodations: [],
    selectedSourceAccommodation: '',
    copying: false,
    hasAccommodationsWithRoomData: false,
    roomTypes: [],
    tripId: 'trip-1',
    accommodationId: 'acc-1',
    ...overrides,
  } as unknown as RoomManagementState;
  hook.handlers = new Proxy({} as RoomManagementHandlers, { get: () => vi.fn() });
  const Intl = wrapper;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Intl>
        <RoomManagementPage />
      </Intl>
    </QueryClientProvider>,
  );
}

describe('Kamerindeling overview: guides in rooms', () => {
  it('lists the guide after the pilgrims, with the Begeleider badge', () => {
    renderOverview();

    const roomOne = screen.getByRole('group', { name: '101' });
    expect(roomOne).toHaveTextContent('Ahmed AliAmina BakkerBegeleider');
  });

  it('counts the guide as a bed', () => {
    renderOverview();

    const roomOne = screen.getByRole('group', { name: '101' });
    expect(within(roomOne).getByText(/2\/2/)).toBeInTheDocument();
  });

  it('leaves a room without a guide exactly as before', () => {
    renderOverview();

    const roomTwo = screen.getByRole('group', { name: '102' });
    expect(roomTwo).toHaveTextContent('Ahmed Ali');
    expect(within(roomTwo).queryByText('Begeleider')).not.toBeInTheDocument();
    expect(within(roomTwo).getByText(/1\/2/)).toBeInTheDocument();
  });

  it('does not list a guide with a room as unplaced', () => {
    renderOverview();

    expect(screen.getByText('Niet geplaatst (0)')).toBeInTheDocument();
  });
});

describe('Kamerindeling overview: starting the automatic assignment', () => {
  it('tells the organiser that rooms with a guide stay as they are', () => {
    renderOverview({ showConfirmationModal: true });

    expect(
      screen.getByText(/Kamers waar een begeleider in staat blijven ongewijzigd/),
    ).toBeInTheDocument();
  });

  it('asks to start it for all hotels of the trip (card #866)', () => {
    renderOverview({ showConfirmationModal: true });

    expect(
      screen.getByText(
        /Wil je nu de automatische kamerverdeling starten voor alle hotels van deze reis\?/,
      ),
    ).toBeInTheDocument();
  });
});

describe('Kamerindeling overview: removing rooms in the availability editor', () => {
  it('warns that the placement of a guide lapses with the removed room', () => {
    renderOverview({
      showRoomRemovalModal: true,
      pendingRoomChanges: {
        needsConfirmation: true,
        totalAffectedPilgrims: 0,
        changes: {},
        roomTypeCounts: [],
        affectedRooms: [
          {
            room_number: '101',
            room_type: '2-persoons',
            guide_assignments: [{ id: 'rga-1', guide_id: GUIDE.id, assigned_at: '', guide: GUIDE }],
          },
        ],
      },
    });

    expect(
      screen.getByText(
        /In kamer 101 staat begeleider Amina Bakker\. Als je de kamer verwijdert, vervalt deze plaatsing\./,
      ),
    ).toBeInTheDocument();
  });
});
