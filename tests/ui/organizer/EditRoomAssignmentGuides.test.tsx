import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type {
  EditRoomAssignmentHandlers,
  EditRoomAssignmentState,
} from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/use-edit-room-assignment';
import type { GroupGuide, Pilgrim, RoomAvailability } from '@/lib/types';

import EditRoomAssignmentPage from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

/**
 * Card #680: the "Kamerindeling wijzigen" screen shows the guides in the rooms, lets the
 * organiser add, move and remove them, and keeps them out of "Niet geplaatst in kamer".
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

const hook: {
  state: EditRoomAssignmentState;
  handlers: EditRoomAssignmentHandlers;
} = { state: {} as EditRoomAssignmentState, handlers: {} as EditRoomAssignmentHandlers };

vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/use-edit-room-assignment',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useEditRoomAssignment: () => hook,
  }),
);

const AMINA: GroupGuide = { id: 'g-amina', first_name: 'Amina', last_name: 'Bakker' };
const YUSUF: GroupGuide = { id: 'g-yusuf', first_name: 'Yusuf', last_name: 'Aydin' };

function roomWithGuide(
  id: string,
  roomNumber: string,
  guide?: GroupGuide,
  places = 2,
): RoomAvailability {
  return {
    id,
    accommodation_id: 'acc-1',
    room_number: roomNumber,
    room_type: '2-persoons',
    places,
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
    guide_assignments: guide
      ? [
          {
            id: `rga-${id}`,
            guide_id: guide.id,
            assigned_at: '',
            guide: { ...guide, gender: null },
          },
        ]
      : [],
  };
}

const ROOM_ONE = roomWithGuide('r1', '101', AMINA);
const ROOM_TWO = roomWithGuide('r2', '102');

function handlers(): EditRoomAssignmentHandlers {
  return {
    handleRoomSelect: vi.fn(),
    handleEditRoomName: vi.fn(),
    handleSaveRoomName: vi.fn(),
    handleCancelEditRoomName: vi.fn(),
    handleDeleteRoom: vi.fn(),
    confirmDeleteRoom: vi.fn(),
    handleRemovePilgrim: vi.fn(),
    handleAddPilgrim: vi.fn(),
    handleAddGuide: vi.fn(),
    handleMoveGuide: vi.fn(),
    handleRemoveGuide: vi.fn(),
    setSearchQuery: vi.fn(),
    setNewRoomName: vi.fn(),
    setShowDeleteRoomModal: vi.fn(),
    navigateBack: vi.fn(),
  } as EditRoomAssignmentHandlers;
}

function stateFor(overrides: Partial<EditRoomAssignmentState> = {}): EditRoomAssignmentState {
  return {
    user: null,
    trip: null,
    accommodation: { hotel_name: 'Hotel Haram', city: 'Mekka' },
    roomAvailability: [ROOM_ONE, ROOM_TWO],
    unassignedPilgrims: [],
    selectedRoom: ROOM_TWO,
    loading: false,
    error: null,
    saving: false,
    editingRoomName: false,
    newRoomName: '',
    searchQuery: '',
    showDeleteRoomModal: false,
    guideEntries: [
      { guide: AMINA, room: { id: 'r1', room_number: '101' }, assignmentId: 'rga-r1' },
      { guide: YUSUF, room: null, assignmentId: null },
    ],
    tripGuides: [AMINA, YUSUF],
    ...overrides,
  } as unknown as EditRoomAssignmentState;
}

function renderPage(overrides: Partial<EditRoomAssignmentState> = {}) {
  hook.state = stateFor(overrides);
  render(<EditRoomAssignmentPage />, { wrapper });
}

beforeEach(() => {
  hook.handlers = handlers();
});

describe('Kamerindeling wijzigen: guides in the room list', () => {
  it('shows the guide in the room list with the Begeleider badge, after the pilgrims', () => {
    renderPage();

    const row = screen.getByRole('row', { name: /101/ });
    expect(row).toHaveTextContent('Ahmed Ali, Amina BakkerBegeleider');
  });

  it('counts the guide as a bed: 2/2 for a pilgrim and a guide in a double room', () => {
    renderPage();

    const row = screen.getByRole('row', { name: /101/ });
    expect(within(row).getByText(/2\/2/)).toBeInTheDocument();
  });

  it('keeps a room without a guide exactly as before', () => {
    renderPage();

    const row = screen.getByRole('row', { name: /102/ });
    expect(row).toHaveTextContent('Ahmed Ali');
    expect(within(row).queryByText('Begeleider')).not.toBeInTheDocument();
    expect(within(row).getByText(/1\/2/)).toBeInTheDocument();
  });
});

describe('Kamerindeling wijzigen: the selected room', () => {
  it('lists the guide of the selected room with a remove button', async () => {
    renderPage({ selectedRoom: ROOM_ONE });

    await userEvent.click(
      screen.getByRole('button', { name: 'Amina Bakker uit kamer verwijderen' }),
    );

    expect(hook.handlers.handleRemoveGuide).toHaveBeenCalledWith('rga-r1');
  });

  it('does not offer a guide remove button in a room without guides', () => {
    renderPage({ selectedRoom: ROOM_TWO });

    expect(screen.queryByRole('button', { name: /uit kamer verwijderen/ })).not.toBeInTheDocument();
  });
});

describe('Kamerindeling wijzigen: the Begeleiders panel', () => {
  it('adds a guide without a room to the selected room', async () => {
    renderPage({ selectedRoom: ROOM_TWO });

    await userEvent.click(
      screen.getByRole('button', { name: 'Yusuf Aydin toevoegen aan kamer 102' }),
    );

    expect(hook.handlers.handleAddGuide).toHaveBeenCalledWith('g-yusuf');
  });

  it('moves a guide who sits in another room to the selected room', async () => {
    renderPage({ selectedRoom: ROOM_TWO });

    await userEvent.click(
      screen.getByRole('button', { name: 'Amina Bakker verplaatsen naar kamer 102' }),
    );

    expect(hook.handlers.handleMoveGuide).toHaveBeenCalledWith('g-amina');
  });

  it('is not rendered for a trip without guides', () => {
    renderPage({ guideEntries: [], tripGuides: [] });

    expect(
      screen.queryByRole('region', { name: 'Begeleiders van deze reis' }),
    ).not.toBeInTheDocument();
  });

  it('keeps guides out of "Niet geplaatst in kamer"', () => {
    renderPage({ unassignedPilgrims: [] });

    expect(screen.getByText('Niet geplaatst in kamer (0)')).toBeInTheDocument();
    expect(screen.getByText('Alle pelgrims zijn toegewezen aan kamers')).toBeInTheDocument();
  });
});

describe('Kamerindeling wijzigen: refusals and deleting a room', () => {
  it('shows a server refusal of a guide change in the same banner as pilgrim refusals', () => {
    renderPage({ error: 'Deze kamer is voor mannen.' });

    expect(screen.getByText('Deze kamer is voor mannen.')).toBeInTheDocument();
  });

  it('warns that the guides of the room leave it when the room is deleted', () => {
    renderPage({ selectedRoom: ROOM_ONE, showDeleteRoomModal: true });

    expect(
      screen.getByText(
        'Weet je zeker dat je kamer 101 wilt verwijderen? De 1 pelgrim(s) en 1 begeleider(s) in deze kamer worden uit de kamer verwijderd.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps the original warning for a room without guides', () => {
    renderPage({ selectedRoom: ROOM_TWO, showDeleteRoomModal: true });

    expect(
      screen.getByText(
        'Weet je zeker dat je kamer 102 wilt verwijderen? De 1 pelgrim(s) in deze kamer worden uit de kamer verwijderd.',
      ),
    ).toBeInTheDocument();
  });
});

describe('Kamerindeling wijzigen: a pilgrim of the other hotel', () => {
  const upgradeStay = {
    stayId: 'acc-0',
    stays: [
      {
        pilgrimId: 'pilgrim-r2',
        stayAccommodationId: 'acc-0',
        bookedAccommodationId: 'acc-0',
        actualAccommodationId: 'acc-1',
        hasBed: true,
        otherHotelConfirmed: true,
      },
    ],
  };

  it('labels the pilgrim who booked another hotel', () => {
    renderPage({ upgradeStay, accommodation: { id: 'acc-1' } as never });

    expect(screen.getByText('Ander hotel geboekt')).toBeInTheDocument();
  });

  it('labels nobody in a city with one hotel', () => {
    renderPage({ upgradeStay: null });

    expect(screen.queryByText('Ander hotel geboekt')).not.toBeInTheDocument();
  });
});
