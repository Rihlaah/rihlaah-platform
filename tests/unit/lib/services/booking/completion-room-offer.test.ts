import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  applySoftReset,
  fetchBookingRoomInventory,
} from '@/lib/services/booking/completion-booking';
import { loadRoomOfferOfToken, roomOfferOf } from '@/lib/services/booking/completion-room-offer';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import type { CompletionBooking } from '@/lib/services/booking/completion-booking';

// Card #865: the profile form offers the booked rooms of `booking_room_inventory`.

const { rpc, tokenRow } = vi.hoisted(() => ({
  rpc: vi.fn(),
  tokenRow: { current: null as unknown },
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc,
    from: (table: string) => {
      const result =
        table === 'booking_completion_tokens'
          ? { data: structuredClone(tokenRow.current), error: null }
          : { data: [], error: null };
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'in']) {
        builder[method] = () => builder;
      }
      builder.single = async () => result;
      builder.then = (resolve: (value: unknown) => void) => resolve(result);
      return builder;
    },
  }),
}));

const DOUBLE = '2-persoons';
const ROOMS = [
  { room_type: DOUBLE, room_number: 2, places: 2, display_number: 2 },
  { room_type: DOUBLE, room_number: 1, places: 2, display_number: 1 },
];
const VIEW_MISSING = { data: null, error: { code: 'PGRST202', message: 'no view' } };

function pilgrim(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    pilgrim_id: null,
    type: 'dependent',
    first_name: id,
    last_name: null,
    email: null,
    passport_number: null,
    person_type_label: 'Volwassenen',
    preferred_roomtype: DOUBLE,
    preferred_room_number: null,
    ...overrides,
  };
}

function booking(pilgrims: ReturnType<typeof pilgrim>[]): CompletionBooking {
  return {
    id: 'booking-1',
    booking_number: 'B-1',
    total_amount: 0,
    deposit_amount: null,
    payment_status: 'unpaid',
    booking_status: 'confirmed',
    organization_id: 'org-1',
    room_selection: [{ room_type_label: DOUBLE, quantity: 4 }],
    person_types_snapshot: DEFAULT_PERSON_TYPES,
    trip: { id: 'trip-1', trip_name: 'Umrah', start_date: null, end_date: null },
    booking_pilgrims: pilgrims,
  };
}

function tokenFor(pilgrims: ReturnType<typeof pilgrim>[], token: Record<string, unknown> = {}) {
  return {
    id: 'ct-1',
    booking_id: 'booking-1',
    expires_at: '2999-01-01T00:00:00Z',
    used_at: null,
    bookings: booking(pilgrims),
    ...token,
  };
}

function answer(view: unknown, inventory: unknown = { data: ROOMS, error: null }) {
  rpc.mockImplementation(async (name: string) =>
    name === 'booking_room_inventory' ? inventory : view,
  );
}

beforeEach(() => {
  rpc.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('applySoftReset', () => {
  it('keeps the room of a person with a room number and clears a bare room type', () => {
    const reset = applySoftReset(
      booking([pilgrim('main', { type: 'main', preferred_room_number: 1 }), pilgrim('other')]),
    );

    expect(reset.booking_pilgrims?.map((person) => person.preferred_roomtype)).toEqual([
      DOUBLE,
      null,
    ]);
    expect(reset.booking_pilgrims?.[0].preferred_room_number).toBe(1);
  });
});

describe('fetchBookingRoomInventory', () => {
  it('asks the booked rooms of the booking and orders them', async () => {
    answer(VIEW_MISSING);

    const rooms = await fetchBookingRoomInventory('booking-1');

    expect(rpc).toHaveBeenCalledWith('booking_room_inventory', { p_booking_id: 'booking-1' });
    expect(rooms.map((room) => room.display_number)).toEqual([1, 2]);
  });

  it('throws instead of falling back to room types', async () => {
    answer(VIEW_MISSING, { data: null, error: { message: 'boom' } });

    await expect(fetchBookingRoomInventory('booking-1')).rejects.toThrow('Room inventory failed');
  });
});

describe('roomOfferOf', () => {
  const pilgrims = [
    pilgrim('main', { type: 'main', preferred_room_number: 1 }),
    pilgrim('typed'),
    pilgrim('baby', { person_type_label: "Baby's", preferred_room_number: 2 }),
    pilgrim('new'),
  ];

  it('takes no places off for a full link', () => {
    const offer = roomOfferOf({
      booking: booking(pilgrims),
      scope: { isPartial: false, bookingPilgrimIds: [] },
      personTypes: DEFAULT_PERSON_TYPES,
      rooms: ROOMS,
    });

    expect(offer.takenElsewhere).toEqual([]);
    expect(offer.typePlaces).toEqual({ [DOUBLE]: 4 });
  });

  it('counts the persons with a bed outside a partial link', () => {
    const offer = roomOfferOf({
      booking: booking(pilgrims),
      scope: { isPartial: true, bookingPilgrimIds: ['new'] },
      personTypes: DEFAULT_PERSON_TYPES,
      rooms: ROOMS,
    });

    expect(offer.takenElsewhere).toEqual([{ roomType: DOUBLE, roomNumber: 1 }]);
    expect(offer.typePlaces).toEqual({ [DOUBLE]: 2 });
  });
});

describe('loadRoomOfferOfToken', () => {
  const pilgrims = [pilgrim('main', { type: 'main' })];

  it('reads the current rooms of the link', async () => {
    tokenRow.current = tokenFor(pilgrims);
    answer(VIEW_MISSING);

    const offer = await loadRoomOfferOfToken('tok');

    expect(offer?.rooms).toHaveLength(2);
  });

  it.each([
    ['used', { used_at: '2026-01-01T00:00:00Z' }],
    ['expired', { expires_at: '2000-01-01T00:00:00Z' }],
  ])('answers nothing for a %s link', async (_name, token) => {
    tokenRow.current = tokenFor(pilgrims, token);
    answer(VIEW_MISSING);

    expect(await loadRoomOfferOfToken('tok')).toBeNull();
    expect(rpc).not.toHaveBeenCalledWith('booking_room_inventory', expect.anything());
  });

  it('answers nothing for an unknown link', async () => {
    tokenRow.current = null;
    answer(VIEW_MISSING);

    expect(await loadRoomOfferOfToken('tok')).toBeNull();
  });
});
