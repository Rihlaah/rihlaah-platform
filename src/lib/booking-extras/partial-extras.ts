import type {
  BookedExtraAssignment,
  ExtraAssignmentEntry,
  ExtraAssignmentPayload,
} from './extras-assignment';

/**
 * Card #647: with a partial completion token the booker only distributes the
 * extras among the token's persons. What is already assigned to other persons
 * stays as it is, so the quantity left to hand out shrinks accordingly.
 */

function sumQuantity(entries: ExtraAssignmentEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.quantity, 0);
}

function scopeExtra(extra: BookedExtraAssignment, personIds: Set<string>): BookedExtraAssignment {
  const own = extra.assignments.filter((entry) => personIds.has(entry.booking_pilgrim_id));
  const others = extra.assignments.filter((entry) => !personIds.has(entry.booking_pilgrim_id));
  return {
    ...extra,
    booked_quantity: Math.max(0, extra.booked_quantity - sumQuantity(others)),
    assigned_quantity: sumQuantity(own),
    assignments: own,
  };
}

/** Extras as the token's persons see them; extras with nothing left to hand out are dropped. */
export function scopeExtrasToPersons(
  extras: BookedExtraAssignment[],
  bookingPilgrimIds: string[],
): BookedExtraAssignment[] {
  const personIds = new Set(bookingPilgrimIds);
  return extras
    .map((extra) => scopeExtra(extra, personIds))
    .filter((extra) => extra.booked_quantity > 0);
}

interface MergeInput {
  payloads: ExtraAssignmentPayload[];
  current: BookedExtraAssignment[];
  bookingPilgrimIds: string[];
}

/** Submitted entries of the token's persons plus the untouched current entries of everyone else. */
export function mergeAssignmentsForPartialToken(input: MergeInput): ExtraAssignmentPayload[] {
  const personIds = new Set(input.bookingPilgrimIds);
  return input.payloads.map((payload) => {
    const currentExtra = input.current.find((extra) => extra.extra_code === payload.extra_code);
    const kept = (currentExtra?.assignments ?? []).filter(
      (entry) => !personIds.has(entry.booking_pilgrim_id),
    );
    return { extra_code: payload.extra_code, assignments: [...kept, ...payload.assignments] };
  });
}
