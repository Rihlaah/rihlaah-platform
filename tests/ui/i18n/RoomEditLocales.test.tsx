import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type {
  EditRoomAssignmentHandlers,
  EditRoomAssignmentState,
} from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/use-edit-room-assignment';
import type { Pilgrim, RoomAvailability } from '@/lib/types';

import EditRoomAssignmentPage from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page';

// Card #703: the room edit screen in Dutch, English and Arabic. The hook keeps
// a Dutch message in its error state; the screen shows it in the reader's language.

const ROOM: RoomAvailability = {
  id: 'r1',
  accommodation_id: 'acc-1',
  room_number: '101',
  room_type: '2-persoons',
  places: 2,
  is_available: true,
  created_at: '',
  updated_at: '',
  assignments: [
    {
      id: 'a1',
      room_availability_id: 'r1',
      pilgrim_id: 'p1',
      assigned_at: '',
      pilgrim: {
        id: 'p1',
        first_name: 'Amina',
        last_name: 'Bakker',
        room_type_booked: '2-persoons',
      } as Pilgrim,
    },
  ],
  guide_assignments: [],
};

const hook = {
  state: {
    loading: false,
    error: 'Fout bij het verwijderen van de kamer',
    accommodation: { hotel_name: 'Hotel Makkah', city: 'Makkah' },
    roomAvailability: [ROOM],
    unassignedPilgrims: [],
    selectedRoom: ROOM,
    saving: false,
    editingRoomName: false,
    newRoomName: '',
    searchQuery: '',
    showDeleteRoomModal: false,
    guideEntries: [],
    tripGuides: [],
  } as unknown as EditRoomAssignmentState,
  handlers: new Proxy({}, { get: () => vi.fn() }) as EditRoomAssignmentHandlers,
};

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-occupancy-person-types',
  () => ({
    useOccupancyPersonTypes: () => ({ personTypes: [], personTypeLabelByPilgrimId: new Map() }),
  }),
);
vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/use-edit-room-assignment',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useEditRoomAssignment: () => hook,
  }),
);

describe('room edit screen', () => {
  it('keeps the Dutch copy', async () => {
    render(<EditRoomAssignmentPage />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByText('Kamerlijst')).toBeInTheDocument();
    expect(screen.getByText('Fout bij het verwijderen van de kamer')).toBeInTheDocument();
    expect(screen.getByText('Alle pelgrims zijn toegewezen aan kamers')).toBeInTheDocument();
  });

  it('speaks English and translates the hook error', async () => {
    render(<EditRoomAssignmentPage />, { wrapper: await intlWrapper('en') });
    expect(screen.getByText('Room list')).toBeInTheDocument();
    expect(screen.getByText('Error removing the room')).toBeInTheDocument();
    expect(screen.getByText('Not placed in a room (0)')).toBeInTheDocument();
    expect(screen.getAllByText('Amina Bakker').length).toBeGreaterThan(0);
  });

  it('speaks Arabic', async () => {
    render(<EditRoomAssignmentPage />, { wrapper: await intlWrapper('ar') });
    expect(screen.getByText('قائمة الغرف')).toBeInTheDocument();
    expect(screen.getByText('خطأ في حذف الغرفة')).toBeInTheDocument();
    expect(screen.getByText('الغرفة 101')).toBeInTheDocument();
  });
});
