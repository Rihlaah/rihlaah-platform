import { vi } from 'vitest';

/**
 * Card #866: a small in-memory database with the hotels, rooms and pilgrims of one trip. It keeps
 * the assignments between runs, so moves by hand and repeated runs behave as in the real tables.
 */

export const TRIP_ID = 'trip-1';
export const DOUBLE = '2-persoons';

export interface PilgrimFixture {
  id: string;
  booking: string;
  gender?: 'male' | 'female';
  /** null = no bed (baby). */
  roomType?: string | null;
  /** The number of the booked room this person chose. */
  chosenRoom?: number;
  isMainBooker?: boolean;
  together?: boolean;
  /** The upgrade hotel this person booked. */
  upgrade?: string;
  /** Card #867: this person's room gets no letter on the room list. */
  unlinked?: boolean;
}

export interface HotelFixture {
  id: string;
  name: string;
  checkIn: string | null;
  upgradeOf?: string;
  hasAvailability?: boolean;
}

export interface RoomFixture {
  id: string;
  hotel: string;
  type?: string;
  /** The gender lock of the room. */
  gender?: 'Male' | 'Female';
}

interface AssignmentRow {
  id: string;
  pilgrim_id: string;
  room_availability_id: string;
  other_hotel_confirmed?: boolean;
}

type Row = Record<string, unknown>;

export const world = {
  hotels: [] as HotelFixture[],
  rooms: [] as RoomFixture[],
  places: {} as Record<string, number>,
  pilgrims: [] as PilgrimFixture[],
  guideRooms: [] as string[],
  assignments: [] as AssignmentRow[],
  reasons: {} as Record<string, string[]>,
  /** Hotels where an insert of assignments fails. */
  refusedHotels: [] as string[],
  /** Card #867: booking number -> the link group of that booking. */
  links: {} as Record<string, string>,
  /** Every read and write, in order: `read:<table>` or `delete` / `insert`. */
  log: [] as string[],
};

export const hotelOf = (roomId: string) =>
  world.rooms.find((room) => room.id === roomId)?.hotel ?? '';

let nextId = 0;

/** Puts a pilgrim in a room by hand, out of the room they had in that hotel. */
export function moveByHand(pilgrimId: string, roomId: string, confirmed = false): void {
  leaveHotel(pilgrimId, hotelOf(roomId));
  nextId += 1;
  world.assignments.push({
    id: `hand-${nextId}`,
    pilgrim_id: pilgrimId,
    room_availability_id: roomId,
    other_hotel_confirmed: confirmed,
  });
}

export function leaveHotel(pilgrimId: string, hotelId: string): void {
  world.assignments = world.assignments.filter(
    (row) => row.pilgrim_id !== pilgrimId || hotelOf(row.room_availability_id) !== hotelId,
  );
}

/** pilgrim id -> room id in this hotel. */
export function roomsIn(hotelId: string): Record<string, string> {
  return Object.fromEntries(
    world.assignments
      .filter((row) => hotelOf(row.room_availability_id) === hotelId)
      .map((row) => [row.pilgrim_id, row.room_availability_id]),
  );
}

/** The groups of people that share a room in this hotel, whatever the room. */
export function roommatesIn(hotelId: string): string[][] {
  const byRoom = new Map<string, string[]>();
  for (const [pilgrimId, roomId] of Object.entries(roomsIn(hotelId))) {
    byRoom.set(roomId, [...(byRoom.get(roomId) ?? []), pilgrimId].sort());
  }
  return [...byRoom.values()].sort((left, right) => left[0].localeCompare(right[0]));
}

const roomTypeOf = (pilgrim: PilgrimFixture) =>
  pilgrim.roomType === undefined ? DOUBLE : pilgrim.roomType;

const TABLES: Record<string, () => Row[]> = {
  trip_accommodations: () =>
    world.hotels.map((hotel) => ({
      id: hotel.id,
      trip_id: TRIP_ID,
      hotel_name: hotel.name,
      city: null,
      check_in_date: hotel.checkIn,
      upgrade_of_id: hotel.upgradeOf ?? null,
    })),
  room_type_counts: () =>
    world.hotels
      .filter((hotel) => hotel.hasAvailability !== false)
      .flatMap((hotel) =>
        Object.entries(world.places).map(([room_type, places]) => ({
          accommodation_id: hotel.id,
          room_type,
          places,
        })),
      ),
  room_availability: () =>
    world.rooms.map((room) => ({
      id: room.id,
      accommodation_id: room.hotel,
      room_number: room.id,
      room_type: room.type ?? DOUBLE,
      gender_type: room.gender ?? null,
    })),
  room_guide_assignments: () =>
    world.guideRooms.map((roomId) => ({
      room_availability_id: roomId,
      guide: { gender: 'male' },
      room_availability: { accommodation_id: hotelOf(roomId) },
    })),
  room_assignments: () =>
    world.assignments.map((row) => ({
      ...row,
      room_availability: {
        accommodation_id: hotelOf(row.room_availability_id),
        room_number: row.room_availability_id,
      },
    })),
  trip_pilgrims: () =>
    world.pilgrims.map((pilgrim) => ({
      id: `tp-${pilgrim.id}`,
      trip_id: TRIP_ID,
      pilgrim_id: pilgrim.id,
      booking_number: pilgrim.booking,
      room_type_booked: roomTypeOf(pilgrim),
      co_bookers_together: pilgrim.together ?? true,
      pilgrims: {
        id: pilgrim.id,
        first_name: pilgrim.id,
        last_name: pilgrim.id,
        gender: pilgrim.gender ?? 'male',
      },
    })),
  booking_pilgrims: () =>
    world.pilgrims.map((pilgrim) => ({
      pilgrim_id: pilgrim.id,
      preferred_roomtype: roomTypeOf(pilgrim),
      preferred_room_number: pilgrim.chosenRoom ?? null,
      type: pilgrim.isMainBooker ? 'main' : 'additional',
      room_unlinked: pilgrim.unlinked ?? false,
      bookings: { trip_id: TRIP_ID, booking_number: pilgrim.booking },
    })),
  booking_room_links: () =>
    Object.entries(world.links).map(([booking, group_id]) => ({
      booking_id: booking,
      group_id,
      trip_id: TRIP_ID,
      bookings: { booking_number: booking },
    })),
};

/** One row per pilgrim and stay, as the backend function `trip_pilgrim_stays` gives them. */
function pilgrimStays(): Row[] {
  const stays = world.hotels.filter((hotel) => !hotel.upgradeOf);
  return stays.flatMap((stay) => {
    const hotelIds = world.hotels
      .filter((hotel) => hotel.id === stay.id || hotel.upgradeOf === stay.id)
      .map((hotel) => hotel.id);
    return world.pilgrims.map((pilgrim) => {
      const booked =
        pilgrim.upgrade && hotelIds.includes(pilgrim.upgrade) ? pilgrim.upgrade : stay.id;
      const placed = world.assignments.find(
        (row) =>
          row.pilgrim_id === pilgrim.id && hotelIds.includes(hotelOf(row.room_availability_id)),
      );
      return {
        pilgrim_id: pilgrim.id,
        stay_accommodation_id: stay.id,
        booked_accommodation_id: booked,
        actual_accommodation_id: placed ? hotelOf(placed.room_availability_id) : booked,
        has_bed: roomTypeOf(pilgrim) !== null,
        other_hotel_confirmed: placed?.other_hotel_confirmed ?? false,
      };
    });
  });
}

const valueAt = (row: Row, path: string): unknown =>
  path.split('.').reduce<unknown>((value, key) => (value as Row | undefined)?.[key], row);

type Filter = (row: Row) => boolean;
type Answer = { data: unknown; error: { message: string } | null };

/** Collects the filters and runs when it is awaited, like the real query builder. */
function query(execute: (matches: Filter) => Answer, filters: Filter[] = []): unknown {
  const narrow = (filter: Filter) => query(execute, [...filters, filter]);
  return {
    eq: (path: string, value: unknown) => narrow((row) => valueAt(row, path) === value),
    in: (path: string, values: unknown[]) => narrow((row) => values.includes(valueAt(row, path))),
    not: (path: string, _operator: string, list: string) =>
      narrow(
        (row) =>
          !list
            .slice(1, -1)
            .split(',')
            .includes(String(valueAt(row, path))),
      ),
    limit: () => query(execute, filters),
    then: (resolve: (answer: Answer) => unknown) =>
      Promise.resolve(execute((row) => filters.every((filter) => filter(row)))).then(resolve),
  };
}

function insertAssignments(rows: AssignmentRow[]): Promise<Answer> {
  world.log.push('insert');
  if (rows.some((row) => world.refusedHotels.includes(hotelOf(row.room_availability_id)))) {
    return Promise.resolve({ data: null, error: { message: 'insert refused' } });
  }
  for (const row of rows) {
    nextId += 1;
    world.assignments.push({ ...row, id: `run-${nextId}` });
  }
  return Promise.resolve({ data: null, error: null });
}

function deleteAssignments(): unknown {
  return query((matches) => {
    world.log.push('delete');
    world.assignments = world.assignments.filter((row) => !matches({ ...row }));
    return { data: null, error: null };
  });
}

function putBack(rows: AssignmentRow[]): Promise<Answer> {
  const known = new Set(world.assignments.map((row) => row.id));
  const missing = rows.filter((row) => !known.has(row.id));
  world.assignments.push(
    ...missing.map(({ id, pilgrim_id, room_availability_id, other_hotel_confirmed }) => ({
      id,
      pilgrim_id,
      room_availability_id,
      other_hotel_confirmed,
    })),
  );
  return Promise.resolve({ data: null, error: null });
}

export const sendAlert = vi.fn();

export const supabaseFake = {
  from: (table: string) => ({
    select: () =>
      query((matches) => {
        world.log.push(`read:${table}`);
        return { data: TABLES[table]().filter(matches), error: null };
      }),
    insert: insertAssignments,
    upsert: putBack,
    delete: deleteAssignments,
    update: () => query(() => ({ data: null, error: null })),
  }),
  rpc: (name: string, args: { p_accommodation_id: string; p_reasons: Row[] }) => {
    if (name === 'trip_pilgrim_stays') {
      return query((matches) => ({ data: pilgrimStays().filter(matches), error: null }));
    }
    const reasons = args.p_reasons.map((reason) => String(reason.pilgrim_id)).sort();
    world.reasons[args.p_accommodation_id] = reasons;
    return Promise.resolve({ data: null, error: null });
  },
};

export const MEDINA = 'medina';
export const MAKKAH = 'mekka';

const roomsOf = (hotel: string, count: number): RoomFixture[] =>
  Array.from({ length: count }, (_, index) => ({ id: `${hotel}-${index + 1}`, hotel }));

/** Medina first, then Mekka, with double rooms; `rooms` says how many each hotel has. */
export function resetWorld(pilgrims: PilgrimFixture[], rooms = { medina: 4, mekka: 4 }): void {
  Object.assign(world, {
    // Not in the order of check-in: the run has to sort them.
    hotels: [
      { id: MAKKAH, name: 'VOCO', checkIn: '2027-05-05' },
      { id: MEDINA, name: 'Anwar', checkIn: '2027-05-01' },
    ],
    rooms: [...roomsOf(MEDINA, rooms.medina), ...roomsOf(MAKKAH, rooms.mekka)],
    places: { [DOUBLE]: 2 },
    pilgrims: [...pilgrims],
    guideRooms: [],
    assignments: [],
    reasons: {},
    refusedHotels: [],
    links: {},
    log: [],
  });
  sendAlert.mockClear();
}
