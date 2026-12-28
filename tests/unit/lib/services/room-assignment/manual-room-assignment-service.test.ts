import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContextSources } from '@/lib/services/room-assignment/manual-assignment-context';
import type { ManualAssignmentContext } from '@/lib/services/room-assignment/manual-assignment-rules';

const buildManualAssignmentContext = vi.fn();
const adminInsert = vi.fn();
const reasonDeleteEq = vi.fn();

vi.mock('@/lib/services/room-assignment/manual-assignment-context', () => ({
  buildManualAssignmentContext: (...args: unknown[]) => buildManualAssignmentContext(...args),
}));

vi.mock('@/lib/observability/report-error', () => ({ reportRepositoryError: vi.fn() }));

function makeAssignmentsTable() {
  const selectChain = { eq: () => selectChain, maybeSingle: () => ({ data: { id: 'ra-1' } }) };
  return { insert: adminInsert, select: () => selectChain };
}

function makeReasonsTable() {
  const deleteChain = {
    eq: (column: string, value: string) => (reasonDeleteEq(column, value), deleteChain),
    error: null,
  };
  return { delete: () => deleteChain };
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) =>
      table === 'room_assignments' ? makeAssignmentsTable() : makeReasonsTable(),
  }),
}));

const { assignPilgrimToRoom } =
  await import('@/lib/services/room-assignment/manual-room-assignment-service');

const SOURCES: ContextSources = {
  trip: { status: 'planned', end_date: '2099-12-31' },
  tripId: 'trip-1',
  room: { id: 'room-1', room_type: '2-persoons', gender_type: 'Male', accommodation_id: 'acc-1' },
  tripPilgrim: { id: 'tp-1', room_type_booked: '2-persoons', gender: 'female' },
};

const FREE_ROOM: ManualAssignmentContext = {
  trip: SOURCES.trip,
  roomGenderType: null,
  roomPlaces: 2,
  bedUsersInRoom: 0,
  pilgrimGender: 'female',
  pilgrimNeedsBed: true,
};

const rpc = vi.fn();
const request = {
  roomAvailabilityId: 'room-1',
  pilgrimId: 'p1',
  userClient: { rpc } as never,
  assignedBy: 'user-1',
};

beforeEach(() => {
  rpc.mockReset();
  adminInsert.mockReset().mockResolvedValue({ error: null });
  reasonDeleteEq.mockReset();
  buildManualAssignmentContext.mockReset().mockResolvedValue(FREE_ROOM);
});

describe('assignPilgrimToRoom', () => {
  it('refuses a gender-lock conflict before any write', async () => {
    buildManualAssignmentContext.mockResolvedValue({ ...FREE_ROOM, roomGenderType: 'Male' });

    const result = await assignPilgrimToRoom(request, SOURCES);

    expect(result).toEqual({
      ok: false,
      code: 'ROOM_GENDER_LOCKED',
      error: 'Deze kamer is voor mannen.',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('writes through rpc_assign_pilgrim_room and clears the stored reason', async () => {
    rpc.mockResolvedValue({ error: null });

    const result = await assignPilgrimToRoom(request, SOURCES);

    expect(rpc).toHaveBeenCalledWith('rpc_assign_pilgrim_room', {
      p_trip_pilgrim_id: 'tp-1',
      p_room_availability_id: 'room-1',
    });
    expect(reasonDeleteEq).toHaveBeenCalledWith('accommodation_id', 'acc-1');
    expect(result).toEqual({ ok: true, assignment: { id: 'ra-1' } });
  });

  it('passes a database refusal on as Dutch copy', async () => {
    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'ROOM_FULL' } });

    const result = await assignPilgrimToRoom(request, SOURCES);

    expect(result).toEqual({ ok: false, code: 'ROOM_FULL', error: 'Deze kamer is vol.' });
  });

  it('never forwards raw database text', async () => {
    rpc.mockResolvedValue({ error: { code: '23505', message: 'duplicate key value violates' } });

    const result = await assignPilgrimToRoom(request, SOURCES);

    expect(result).toMatchObject({ ok: false, code: 'INTERNAL' });
    expect(JSON.stringify(result)).not.toContain('duplicate');
  });

  it('falls back to the pre-checked insert while the RPC is not deployed', async () => {
    rpc.mockResolvedValue({ error: { code: 'PGRST202', message: 'not found' } });

    const result = await assignPilgrimToRoom(request, SOURCES);

    expect(adminInsert).toHaveBeenCalledWith({
      room_availability_id: 'room-1',
      pilgrim_id: 'p1',
      assigned_by: 'user-1',
    });
    expect(result.ok).toBe(true);
  });

  it('tells the database that another hotel than booked was confirmed', async () => {
    rpc.mockResolvedValue({ error: null });

    await assignPilgrimToRoom({ ...request, otherHotelConfirmed: true }, SOURCES);

    expect(rpc).toHaveBeenCalledWith('rpc_assign_pilgrim_room', {
      p_trip_pilgrim_id: 'tp-1',
      p_room_availability_id: 'room-1',
      p_other_hotel_confirmed: true,
    });
  });

  it('keeps the confirmation on the fallback insert', async () => {
    rpc.mockResolvedValue({ error: { code: 'PGRST202', message: 'not found' } });

    await assignPilgrimToRoom({ ...request, otherHotelConfirmed: true }, SOURCES);

    expect(adminInsert).toHaveBeenCalledWith(
      expect.objectContaining({ other_hotel_confirmed: true }),
    );
  });

  it('answers a refusal for another booked hotel with both hotel names', async () => {
    const details = JSON.stringify({
      hotel_name: 'The Address',
      accommodation_id: 'addr',
      booked_hotel_name: 'VOCO',
      booked_accommodation_id: 'voco',
    });
    rpc.mockResolvedValue({
      error: { code: 'P0001', message: 'PILGRIM_BOOKED_OTHER_HOTEL', details },
    });

    const result = await assignPilgrimToRoom(request, SOURCES);

    expect(result).toEqual({
      ok: false,
      code: 'PILGRIM_BOOKED_OTHER_HOTEL',
      error: 'Deze pelgrim heeft een ander hotel geboekt. Bevestig eerst de plaatsing.',
      otherHotel: { hotelName: 'The Address', bookedHotelName: 'VOCO' },
    });
  });
});
