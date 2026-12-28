import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { GuideRoomContext } from '@/lib/services/room-assignment/manual-guide-room-service';

const fetchAssignmentRoom = vi.fn();
const fetchAccommodationTripId = vi.fn();
const fetchTripArchiveFields = vi.fn();
const adminInsert = vi.fn();

vi.mock('@/lib/services/room-assignment/manual-assignment-context', () => ({
  fetchAssignmentRoom: (...args: unknown[]) => fetchAssignmentRoom(...args),
  fetchAccommodationTripId: (...args: unknown[]) => fetchAccommodationTripId(...args),
}));

vi.mock('@/lib/services/trip/trip-archive-guard', () => ({
  fetchTripArchiveFields: (...args: unknown[]) => fetchTripArchiveFields(...args),
}));

vi.mock('@/lib/observability/report-error', () => ({ reportRepositoryError: vi.fn() }));

// The guide table has no INSERT grant: the service must never write through the admin client.
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: () => ({ insert: adminInsert }) }),
}));

const { assignGuideToRoom, loadGuideRoomContext } =
  await import('@/lib/services/room-assignment/manual-guide-room-service');

const CONTEXT: GuideRoomContext = {
  trip: { status: 'planned', end_date: '2099-12-31' },
  tripId: 'trip-1',
  room: { id: 'room-1', room_type: '2-persoons', gender_type: null, accommodation_id: 'acc-1' },
};

const rpc = vi.fn();

function requestFor(move: boolean) {
  return { roomAvailabilityId: 'room-1', guideId: 'guide-1', move, userClient: { rpc } as never };
}

beforeEach(() => {
  rpc.mockReset();
  adminInsert.mockReset();
  fetchAssignmentRoom.mockReset().mockResolvedValue(CONTEXT.room);
  fetchAccommodationTripId.mockReset().mockResolvedValue('trip-1');
  fetchTripArchiveFields.mockReset().mockResolvedValue(CONTEXT.trip);
});

describe('loadGuideRoomContext', () => {
  it('resolves the room, its trip and the trip archive fields', async () => {
    expect(await loadGuideRoomContext('room-1')).toEqual(CONTEXT);
    expect(fetchAccommodationTripId).toHaveBeenCalledWith('acc-1');
    expect(fetchTripArchiveFields).toHaveBeenCalledWith('trip-1');
  });

  it('answers null for an unknown room', async () => {
    fetchAssignmentRoom.mockResolvedValue(null);

    expect(await loadGuideRoomContext('nope')).toBeNull();
  });

  it('answers null when the room belongs to no trip', async () => {
    fetchAccommodationTripId.mockResolvedValue(null);

    expect(await loadGuideRoomContext('room-1')).toBeNull();
  });
});

describe('assignGuideToRoom', () => {
  it('writes through rpc_assign_guide_room with the user client', async () => {
    rpc.mockResolvedValue({
      data: [{ room_guide_assignment_id: 'rga-1', previous_room_availability_id: null }],
      error: null,
    });

    const result = await assignGuideToRoom(requestFor(false), CONTEXT);

    expect(rpc).toHaveBeenCalledWith('rpc_assign_guide_room', {
      p_guide_id: 'guide-1',
      p_room_availability_id: 'room-1',
      p_move: false,
    });
    expect(result).toEqual({ ok: true, assignmentId: 'rga-1', previousRoomAvailabilityId: null });
  });

  it('asks the RPC to move the guide and reports the room they left', async () => {
    rpc.mockResolvedValue({
      data: [{ room_guide_assignment_id: 'rga-2', previous_room_availability_id: 'room-0' }],
      error: null,
    });

    const result = await assignGuideToRoom(requestFor(true), CONTEXT);

    expect(rpc).toHaveBeenCalledWith('rpc_assign_guide_room', {
      p_guide_id: 'guide-1',
      p_room_availability_id: 'room-1',
      p_move: true,
    });
    expect(result).toMatchObject({ ok: true, previousRoomAvailabilityId: 'room-0' });
  });

  it('still succeeds when the RPC answers no row', async () => {
    rpc.mockResolvedValue({ data: null, error: null });

    expect(await assignGuideToRoom(requestFor(false), CONTEXT)).toEqual({
      ok: true,
      assignmentId: null,
      previousRoomAvailabilityId: null,
    });
  });

  it('refuses an archived trip before any write', async () => {
    const archived = { ...CONTEXT, trip: { status: 'archived', end_date: '2099-12-31' } };

    const result = await assignGuideToRoom(requestFor(false), archived);

    expect(result).toMatchObject({ ok: false, code: 'TRIP_ARCHIVED' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['GUIDE_NOT_ON_TRIP', 'Deze begeleider hoort niet bij deze reis.'],
    ['GUIDE_ALREADY_IN_ROOM', 'Deze begeleider staat al in een kamer van dit hotel.'],
    ['ROOM_FULL', 'Deze kamer is vol.'],
    ['ROOM_GENDER_LOCKED:women', 'Deze kamer is voor vrouwen.'],
    ['FORBIDDEN', 'Geen toegang.'],
  ])('passes the database refusal %s on as Dutch copy', async (message, copy) => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message } });

    const result = await assignGuideToRoom(requestFor(false), CONTEXT);

    expect(result).toMatchObject({ ok: false, error: copy });
  });

  it('never forwards raw database text', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate key value violates' },
    });

    const result = await assignGuideToRoom(requestFor(false), CONTEXT);

    expect(result).toMatchObject({ ok: false, code: 'INTERNAL' });
    expect(JSON.stringify(result)).not.toContain('duplicate');
  });

  it('has no service-role fallback when the RPC is missing', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });

    const result = await assignGuideToRoom(requestFor(false), CONTEXT);

    expect(result).toMatchObject({ ok: false, code: 'INTERNAL' });
    expect(adminInsert).not.toHaveBeenCalled();
  });
});
