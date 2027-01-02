import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { GuideRoomContext } from '@/lib/services/room-assignment/manual-guide-room-service';

const adminInsert = vi.fn();

// The table has no INSERT grant: the service must never write through the admin client.
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: () => ({ insert: adminInsert }) }),
}));
vi.mock('@/lib/observability/report-error', () => ({ reportRepositoryError: vi.fn() }));

const { assignOrganizerToRoom } =
  await import('@/lib/services/room-assignment/manual-organizer-room-service');

const CONTEXT: GuideRoomContext = {
  trip: { status: 'planned', end_date: '2099-12-31' },
  tripId: 'trip-1',
  room: { id: 'room-1', room_type: '2-persoons', gender_type: null, accommodation_id: 'acc-1' },
};

const rpc = vi.fn();

function requestFor(move: boolean) {
  return { roomAvailabilityId: 'room-1', userId: 'user-1', move, userClient: { rpc } as never };
}

beforeEach(() => {
  rpc.mockReset();
  adminInsert.mockReset();
});

describe('assignOrganizerToRoom (#869)', () => {
  it.each([false, true])('writes through the RPC with the user client, move %s', async (move) => {
    rpc.mockResolvedValue({
      data: [{ room_organizer_assignment_id: 'roa-1', previous_room_availability_id: null }],
      error: null,
    });

    const result = await assignOrganizerToRoom(requestFor(move), CONTEXT);

    expect(rpc).toHaveBeenCalledWith('rpc_assign_organizer_room', {
      p_user_id: 'user-1',
      p_room_availability_id: 'room-1',
      p_move: move,
    });
    expect(result).toEqual({ ok: true });
    expect(adminInsert).not.toHaveBeenCalled();
  });

  it('refuses an archived trip before any write', async () => {
    const archived = { ...CONTEXT, trip: { status: 'archived', end_date: '2099-12-31' } };

    const result = await assignOrganizerToRoom(requestFor(false), archived);

    expect(result).toMatchObject({ ok: false, code: 'TRIP_ARCHIVED' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['ORGANIZER_NOT_ON_TRIP', 'Deze Organisator (app) hoort niet bij deze reis.'],
    ['ORGANIZER_ALREADY_IN_ROOM', 'Deze Organisator (app) staat al in een kamer van dit hotel.'],
    ['ROOM_FULL', 'Deze kamer is vol.'],
    ['TRIP_ARCHIVED', 'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.'],
    ['FORBIDDEN', 'Geen toegang.'],
  ])('passes the database refusal %s on as Dutch copy', async (message, copy) => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message } });

    const result = await assignOrganizerToRoom(requestFor(false), CONTEXT);

    expect(result).toEqual({ ok: false, code: message, error: copy });
  });

  it('never forwards raw database text', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate key' } });

    const result = await assignOrganizerToRoom(requestFor(false), CONTEXT);

    expect(result).toMatchObject({ ok: false, code: 'INTERNAL' });
    expect(JSON.stringify(result)).not.toContain('duplicate');
  });
});
