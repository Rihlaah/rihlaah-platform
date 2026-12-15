// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { GroupGuide, RoomAvailability, TripWithDetails } from '@/lib/types';

import { useGuideRoomAssignment } from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/use-guide-room-assignment';

/**
 * Card #680: the edit screen adds, moves and removes the guides of the trip. Refusals of the
 * server show up in the same banner as pilgrim refusals.
 */

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

const assignGuide = vi.fn();
const removeGuide = vi.fn();
vi.mock('@/lib/database', () => ({
  roomGuideAssignmentService: {
    assignGuide: (...args: unknown[]) => assignGuide(...args),
    removeGuide: (...args: unknown[]) => removeGuide(...args),
  },
}));

const { RoomAssignmentRefusedError } = await import('@/lib/repositories/room-repository');

const AMINA: GroupGuide = { id: 'g-amina', first_name: 'Amina', last_name: 'Bakker' };

function room(id: string, places: number, guideIds: string[] = []): RoomAvailability {
  return {
    id,
    accommodation_id: 'acc-1',
    room_number: id.toUpperCase(),
    room_type: '2-persoons',
    places,
    is_available: true,
    created_at: '',
    updated_at: '',
    guide_assignments: guideIds.map((guideId) => ({
      id: `rga-${guideId}`,
      guide_id: guideId,
      assigned_at: '',
    })),
  };
}

const RUNNING_TRIP = {
  status: 'planned',
  end_date: '2099-12-31',
  begeleider: AMINA,
  groups: [],
} as unknown as TripWithDetails;

const actions = {
  setError: vi.fn(),
  setSaving: vi.fn(),
  loadRoomData: vi.fn(),
  invalidateRoomCaches: vi.fn(),
};

function setup(
  overrides: {
    trip?: TripWithDetails | null;
    rooms?: RoomAvailability[];
    selected?: RoomAvailability | null;
  } = {},
) {
  const rooms = overrides.rooms ?? [room('r1', 2), room('r2', 2)];
  const selectedRoom = overrides.selected === undefined ? rooms[0] : overrides.selected;
  const read = {
    trip: overrides.trip === undefined ? RUNNING_TRIP : overrides.trip,
    roomAvailability: rooms,
    selectedRoom,
  };
  return renderHook(() => useGuideRoomAssignment(read, actions)).result;
}

beforeEach(() => {
  assignGuide.mockReset().mockResolvedValue({ ok: true });
  removeGuide.mockReset().mockResolvedValue(undefined);
  Object.values(actions).forEach((action) => action.mockReset());
  actions.loadRoomData.mockResolvedValue(undefined);
});

describe('useGuideRoomAssignment: what is offered', () => {
  it('lists the guides of the trip with the room they sit in', () => {
    const result = setup({ rooms: [room('r1', 2, [AMINA.id]), room('r2', 2)] });

    expect(result.current.entries).toEqual([
      { guide: AMINA, room: { id: 'r1', room_number: 'R1' }, assignmentId: `rga-${AMINA.id}` },
    ]);
  });

  it('offers no guide while the trip is still loading', () => {
    const result = setup({ trip: null });

    expect(result.current.entries).toEqual([]);
  });
});

describe('useGuideRoomAssignment: add and move', () => {
  it('adds a guide to the selected room without moving, then refreshes the rooms', async () => {
    const result = setup();

    await act(() => result.current.handleAddGuide(AMINA.id));

    expect(assignGuide).toHaveBeenCalledWith({
      room_availability_id: 'r1',
      guide_id: AMINA.id,
      move: false,
    });
    expect(actions.invalidateRoomCaches).toHaveBeenCalled();
    expect(actions.loadRoomData).toHaveBeenCalledWith(false);
    expect(actions.setError).not.toHaveBeenCalled();
  });

  it('moves a guide to the selected room', async () => {
    const result = setup({ selected: room('r2', 2) });

    await act(() => result.current.handleMoveGuide(AMINA.id));

    expect(assignGuide).toHaveBeenCalledWith({
      room_availability_id: 'r2',
      guide_id: AMINA.id,
      move: true,
    });
  });

  it('marks the screen as saving during the write and clears it after', async () => {
    const result = setup();

    await act(() => result.current.handleAddGuide(AMINA.id));

    expect(actions.setSaving.mock.calls).toEqual([[true], [false]]);
  });

  it('shows the Dutch refusal of the server and does not refresh', async () => {
    assignGuide.mockRejectedValue(
      new RoomAssignmentRefusedError('ROOM_GENDER_LOCKED', 'Deze kamer is voor mannen.'),
    );
    const result = setup();

    await act(() => result.current.handleAddGuide(AMINA.id));

    expect(actions.setError).toHaveBeenCalledWith('Deze kamer is voor mannen.');
    expect(actions.loadRoomData).not.toHaveBeenCalled();
    expect(actions.setSaving).toHaveBeenLastCalledWith(false);
  });

  it('shows a generic Dutch line for an unexpected failure', async () => {
    assignGuide.mockRejectedValue(new Error('network down'));
    const result = setup();

    await act(() => result.current.handleAddGuide(AMINA.id));

    expect(actions.setError).toHaveBeenCalledWith('Fout bij het toevoegen van begeleider');
  });

  it('does nothing without a selected room', async () => {
    const result = setup({ selected: null });

    await act(() => result.current.handleAddGuide(AMINA.id));

    expect(assignGuide).not.toHaveBeenCalled();
  });

  it('refuses a full room before any write: a guide takes a bed', async () => {
    const full = room('r2', 1, ['g-other']);
    const result = setup({ rooms: [full], selected: full });

    await act(() => result.current.handleAddGuide(AMINA.id));

    expect(actions.setError).toHaveBeenCalledWith('Deze kamer is vol.');
    expect(assignGuide).not.toHaveBeenCalled();
  });

  it('refuses an archived trip before any write', async () => {
    const archived = { ...RUNNING_TRIP, status: 'archived' } as unknown as TripWithDetails;
    const result = setup({ trip: archived });

    await act(() => result.current.handleAddGuide(AMINA.id));

    expect(actions.setError).toHaveBeenCalledWith(
      'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.',
    );
    expect(assignGuide).not.toHaveBeenCalled();
  });
});

describe('useGuideRoomAssignment: remove', () => {
  it('removes the guide assignment, then refreshes the rooms', async () => {
    const result = setup();

    await act(() => result.current.handleRemoveGuide('rga-1'));

    expect(removeGuide).toHaveBeenCalledWith('rga-1');
    expect(actions.invalidateRoomCaches).toHaveBeenCalled();
    expect(actions.loadRoomData).toHaveBeenCalledWith(false);
  });

  it('shows a generic Dutch line when the removal fails', async () => {
    removeGuide.mockRejectedValue(new Error('network down'));
    const result = setup();

    await act(() => result.current.handleRemoveGuide('rga-1'));

    expect(actions.setError).toHaveBeenCalledWith('Fout bij het verwijderen van begeleider');
  });

  it('shows the archived message when the trip got archived meanwhile', async () => {
    const { TripArchivedError } = await import('@/lib/services/trip/trip-refusals');
    removeGuide.mockRejectedValue(new TripArchivedError());
    const result = setup();

    await act(() => result.current.handleRemoveGuide('rga-1'));

    expect(actions.setError).toHaveBeenCalledWith(
      'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.',
    );
  });

  it('refuses an archived trip before any delete', async () => {
    const archived = { ...RUNNING_TRIP, end_date: '2000-01-01' } as unknown as TripWithDetails;
    const result = setup({ trip: archived });

    await act(() => result.current.handleRemoveGuide('rga-1'));

    expect(removeGuide).not.toHaveBeenCalled();
    expect(actions.setError).toHaveBeenCalled();
  });
});
