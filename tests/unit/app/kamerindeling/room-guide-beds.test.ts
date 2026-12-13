import { describe, expect, it, vi } from 'vitest';

import type { Pilgrim, RoomAvailability } from '@/lib/types';

import {
  isRoomFull,
  resolveOccupancyButtonTitle,
} from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/use-edit-room-assignment';

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

const TRIPLE_PLACES = 3;

const BED_PILGRIM = { id: 'p-new', room_type_booked: '3-persoons' } as Pilgrim;
const BABY = { id: 'baby', room_type_booked: null } as Pilgrim;

function occupant(id: string, roomTypeBooked: string | null) {
  return {
    id: `assignment-${id}`,
    room_availability_id: 'room-1',
    pilgrim_id: id,
    assigned_at: '2026-12-13T00:00:00Z',
    pilgrim: { id, room_type_booked: roomTypeBooked } as Pilgrim,
  };
}

function guide(id: string) {
  return { id: `guide-assignment-${id}`, guide_id: id, assigned_at: '2026-12-13T00:00:00Z' };
}

function triple(
  parts: Pick<RoomAvailability, 'assignments' | 'guide_assignments'>,
): RoomAvailability {
  return {
    id: 'room-1',
    accommodation_id: 'acc-1',
    room_number: '101',
    room_type: '3-persoons',
    places: TRIPLE_PLACES,
    is_available: true,
    created_at: '',
    updated_at: '',
    ...parts,
  };
}

describe('isRoomFull next to a guide (card #680)', () => {
  it('is full when a guide and two pilgrims fill a triple', () => {
    const room = triple({
      assignments: [occupant('p1', '3-persoons'), occupant('p2', '3-persoons')],
      guide_assignments: [guide('g1')],
    });

    expect(isRoomFull(room, BED_PILGRIM)).toBe(true);
  });

  it('is not full with two pilgrims and no guide', () => {
    const room = triple({
      assignments: [occupant('p1', '3-persoons'), occupant('p2', '3-persoons')],
      guide_assignments: [],
    });

    expect(isRoomFull(room, BED_PILGRIM)).toBe(false);
  });

  it('is not full when the room has no guide_assignments key at all', () => {
    const room = triple({ assignments: [occupant('p1', '3-persoons')] });

    expect(isRoomFull(room, BED_PILGRIM)).toBe(false);
  });

  it('never blocks a bedless pilgrim, also not in a room the guide filled', () => {
    const room = triple({
      assignments: [occupant('p1', '3-persoons'), occupant('p2', '3-persoons')],
      guide_assignments: [guide('g1')],
    });

    expect(isRoomFull(room, BABY)).toBe(false);
  });

  it('titles the add button "Kamer is vol" when guides fill the room', () => {
    const room = triple({
      assignments: [occupant('p1', '3-persoons')],
      guide_assignments: [guide('g1'), guide('g2')],
    });

    expect(resolveOccupancyButtonTitle(room, BED_PILGRIM, 'Baby')).toBe('Kamer is vol');
  });
});
