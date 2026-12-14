import { beforeEach, describe, expect, it, vi } from 'vitest';

// UC-CHAOS-030: the booking page shows "Uitverkocht" once no offered room
// type has a place left (rihlaah-backend room_type_places_left).

let rpcAnswer: { data: unknown; error: { message: string } | null };
const rpcMock = vi.fn(async (_procedure: string, _args: Record<string, unknown>) => rpcAnswer);

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: rpcMock }),
}));

const { fetchRoomPlacesLeft, isSoldOutByPlaces } =
  await import('@/lib/services/booking/room-places-left');

const FOUR_BED_PLACES_LEFT = 3;

beforeEach(() => {
  rpcMock.mockClear();
  rpcAnswer = { data: [], error: null };
});

describe('fetchRoomPlacesLeft', () => {
  it('maps the room type names to their places left', async () => {
    rpcAnswer = {
      data: [
        { room_type: '2-persoons', places_left: 0 },
        { room_type: '4-persoons', places_left: FOUR_BED_PLACES_LEFT },
      ],
      error: null,
    };

    const placesLeft = await fetchRoomPlacesLeft('trip-1');

    expect(rpcMock).toHaveBeenCalledWith('room_type_places_left', { p_trip_id: 'trip-1' });
    expect(placesLeft).toEqual(
      new Map([
        ['2-persoons', 0],
        ['4-persoons', FOUR_BED_PLACES_LEFT],
      ]),
    );
  });

  it('answers an empty map when the lookup fails, so the page still opens', async () => {
    rpcAnswer = { data: null, error: { message: 'boom' } };

    expect(await fetchRoomPlacesLeft('trip-1')).toEqual(new Map());
  });
});

describe('isSoldOutByPlaces', () => {
  it('is sold out when every room type has no place left', () => {
    const placesLeft = new Map([
      ['2-persoons', 0],
      ['4-persoons', -1],
    ]);

    expect(isSoldOutByPlaces(['2-persoons', '4-persoons'], placesLeft)).toBe(true);
  });

  it('is not sold out while one room type has a place left', () => {
    const placesLeft = new Map([
      ['2-persoons', 0],
      ['4-persoons', 2],
    ]);

    expect(isSoldOutByPlaces(['2-persoons', '4-persoons'], placesLeft)).toBe(false);
  });

  it('treats a room type without a limit as free', () => {
    expect(isSoldOutByPlaces(['2-persoons'], new Map())).toBe(false);
  });

  it('is not sold out by places when the trip offers no room types', () => {
    expect(isSoldOutByPlaces([], new Map())).toBe(false);
  });
});
