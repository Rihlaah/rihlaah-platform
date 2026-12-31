import { vi } from 'vitest';

import { hotelOf, moveByHand, supabaseFake, TRIP_ID, world } from './trip-run-world';

/**
 * Card #866: the trip of `trip-run-world` with the writes of a move by hand: the RPC and the delete
 * with the organizer's session, and the stored reasons with the service role.
 */

type Answer = { data: unknown; error: { message: string; code?: string } | null };
type Reason = { pilgrim_id: string; accommodation_id: string; reason: string };

export const reasons: { rows: Reason[] } = { rows: [] };

/** What the database answers for a room, e.g. ROOM_FULL when somebody was faster. */
export const refusedRooms = new Map<string, string>();

/** True when row-level security lets the organizer delete nothing. */
export const session = { mayDelete: true };

const answer = (data: unknown): Promise<Answer> => Promise.resolve({ data, error: null });

/** A query with only `eq` and `in` filters that runs at its last call. */
function filtered<Row>(rows: () => Row[], finish: (matched: Row[]) => Promise<Answer>) {
  const filters: Array<(row: Row) => boolean> = [];
  const matched = () => rows().filter((row) => filters.every((filter) => filter(row)));
  const chain = {
    eq: (column: keyof Row, value: unknown) => {
      filters.push((row) => row[column] === value);
      return chain;
    },
    in: (column: keyof Row, values: unknown[]) => {
      filters.push((row) => values.includes(row[column]));
      return chain;
    },
    order: () => chain,
    limit: () => finish(matched()),
    select: () => finish(matched()),
    maybeSingle: async () => ({ data: matched()[0] ?? null, error: null }),
    then: (resolve: (value: Answer) => unknown) => finish(matched()).then(resolve),
  };
  return chain;
}

const reasonsTable = {
  select: () => filtered(() => reasons.rows, answer),
  insert: (row: Reason) => {
    reasons.rows.push(row);
    return answer(null);
  },
  delete: () =>
    filtered(
      () => reasons.rows,
      (gone) => {
        reasons.rows = reasons.rows.filter((row) => !gone.includes(row));
        return answer(null);
      },
    ),
};

/** The tables the run reads as a list; a move also reads one row of them. */
function readOnlyTable(table: string) {
  const { select } = supabaseFake.from(table);
  return {
    select: () => {
      type Chain = { eq: (path: string, value: unknown) => Chain } & PromiseLike<Answer>;
      const withSingle = (chain: Chain): object => ({
        ...chain,
        eq: (path: string, value: unknown) => withSingle(chain.eq(path, value)),
        maybeSingle: async () => ({
          data: ((await chain).data as unknown[])[0] ?? null,
          error: null,
        }),
      });
      return withSingle(select() as Chain);
    },
  };
}

const TRIP = { id: TRIP_ID, status: 'planned', end_date: '2099-12-31' };

export const adminFake = {
  from: (table: string) => {
    if (table === 'unassigned_pilgrim_reasons') {
      return reasonsTable;
    }
    return table === 'trips'
      ? { select: () => filtered(() => [TRIP], answer) }
      : readOnlyTable(table);
  },
  rpc: supabaseFake.rpc,
};

interface AssignArguments {
  p_trip_pilgrim_id: string;
  p_room_availability_id: string;
  p_other_hotel_confirmed?: boolean;
}

export const assignRpc = vi.fn(async (_name: string, args: AssignArguments): Promise<Answer> => {
  const roomId = args.p_room_availability_id;
  const refusal = refusedRooms.get(roomId);
  if (refusal) {
    return { data: null, error: { code: 'P0001', message: refusal } };
  }
  moveByHand(args.p_trip_pilgrim_id.replace('tp-', ''), roomId, args.p_other_hotel_confirmed);
  return { data: null, error: null };
});

export const organizerSession = {
  rpc: assignRpc,
  from: () => ({
    delete: () =>
      filtered(
        () => world.assignments,
        (gone) => {
          const deleted = session.mayDelete ? gone : [];
          world.assignments = world.assignments.filter((row) => !deleted.includes(row));
          return answer(deleted.map(({ id }) => ({ id })));
        },
      ),
  }),
};

/** The hotels that got a write through the RPC, one entry per call. */
export const hotelsOfRpcCalls = () =>
  assignRpc.mock.calls.map(([, args]) => hotelOf(args.p_room_availability_id));

export function resetMirrorWorld(): void {
  reasons.rows = [];
  refusedRooms.clear();
  session.mayDelete = true;
  assignRpc.mockClear();
}
