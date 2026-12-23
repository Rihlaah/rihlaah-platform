import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { dutchText } from '@/lib/i18n/dutch-text';

import type { ApiErrorCode } from '@/lib/helpers/api-error';
import type { Translate } from '@/lib/i18n/translate';

/**
 * Pure logic for card #612: the main booker assigns booked extras to the
 * pilgrims of the booking in complete-profile. The backend (card #611) holds
 * the authoritative rules; this mirrors them so the form can guide the user.
 */

export interface ExtraAssignmentEntry {
  booking_pilgrim_id: string;
  quantity: number;
}

/** One booked extra, as read through `get_booking_extras_assignment`. */
export interface BookedExtraAssignment {
  extra_code: string;
  extra_name: string;
  booked_quantity: number;
  assigned_quantity: number;
  assignments: ExtraAssignmentEntry[];
  /** Card #795: recorded at booking time; 1, or null / absent = no limit. */
  max_per_person?: number | null;
  /** Card #802: recorded at booking time, on a hotel upgrade only. */
  category?: string;
  trip_accommodation_id?: string | null;
}

/** Entered amounts: extra code -> booking pilgrim id -> quantity. */
export type ExtraQuantities = Record<string, Record<string, number>>;

export interface ExtraAssignmentPayload {
  extra_code: string;
  assignments: ExtraAssignmentEntry[];
}

export interface AutoAssignedExtraSummary {
  extraCode: string;
  text: string;
}

/** Backend rule: one pilgrim gets everything, or quantity == pilgrim count gives 1 each. */
export function isAutoAssignmentRule(bookedQuantity: number, pilgrimCount: number): boolean {
  return pilgrimCount === 1 || bookedQuantity === pilgrimCount;
}

/**
 * An extra needs a question unless the backend already auto-assigned it.
 * If the rule applies but the rows are missing (legacy booking), the booker
 * is asked after all so completion cannot fail on it.
 */
export function needsManualAssignment(
  extra: BookedExtraAssignment,
  pilgrimCount: number,
  bedCount: number = pilgrimCount,
): boolean {
  // Card #802: a hotel upgrade is handed out among the persons with a bed only.
  const assignable = isUpgradeExtra(extra) ? bedCount : pilgrimCount;
  const autoAssigned =
    isAutoAssignmentRule(extra.booked_quantity, assignable) &&
    extra.assigned_quantity === extra.booked_quantity;
  return !autoAssigned;
}

export function splitExtras(
  extras: BookedExtraAssignment[],
  pilgrimCount: number,
  bedCount: number = pilgrimCount,
) {
  // A partial link without a person with a bed has no one to give an upgrade to.
  const shown = extras.filter((extra) => bedCount > 0 || !isUpgradeExtra(extra));
  const isManual = (extra: BookedExtraAssignment) =>
    needsManualAssignment(extra, pilgrimCount, bedCount);
  return { manual: shown.filter(isManual), automatic: shown.filter((extra) => !isManual(extra)) };
}

// Card #703: the sentence is in the language of the page; without a translator it is Dutch.
export function describeAutoAssignedExtra(
  extra: BookedExtraAssignment,
  pilgrimCount: number,
  translate: Translate = dutchText('public.completeProfile.extras'),
): AutoAssignedExtraSummary {
  const key = pilgrimCount === 1 ? 'autoAssignedSingle' : 'autoAssignedEach';
  const text = translate(key, { name: extra.extra_name, quantity: extra.booked_quantity });
  return { extraCode: extra.extra_code, text };
}

export function buildInitialQuantities(extras: BookedExtraAssignment[]): ExtraQuantities {
  const quantities: ExtraQuantities = {};
  for (const extra of extras) {
    quantities[extra.extra_code] = Object.fromEntries(
      extra.assignments.map((entry) => [entry.booking_pilgrim_id, entry.quantity]),
    );
  }
  return quantities;
}

export function assignedTotal(pilgrimQuantities: Record<string, number> | undefined): number {
  return Object.values(pilgrimQuantities ?? {}).reduce((sum, quantity) => sum + quantity, 0);
}

/** "Nog toe te wijzen: n". Negative when over-assigned. */
export function remainingToAssign(
  bookedQuantity: number,
  pilgrimQuantities: Record<string, number> | undefined,
): number {
  return bookedQuantity - assignedTotal(pilgrimQuantities);
}

/** Card #795: whether a pilgrim holding `quantity` of the extra may get one more. */
export function canAssignMore(
  extra: Pick<BookedExtraAssignment, 'max_per_person'>,
  quantity: number,
): boolean {
  return extra.max_per_person !== 1 || quantity < 1;
}

interface SelectionLine {
  extra_code?: string;
  code?: string;
  name?: string;
  max_per_person?: number | null;
  category?: string;
  trip_accommodation_id?: string | null;
}

function isLineOf(line: SelectionLine, extra: BookedExtraAssignment): boolean {
  const code = line.extra_code || line.code;
  return code === extra.extra_code || line.name === extra.extra_name;
}

/**
 * Card #795: adds the maximum the booking recorded in `extras_selection` to the
 * booked extras. A booking without a recorded maximum stays unchanged.
 */
export function withRecordedMaximum<T extends BookedExtraAssignment>(
  extras: T[],
  selection: unknown,
): T[] {
  const lines = (Array.isArray(selection) ? selection : []) as SelectionLine[];
  return extras.map((extra) => {
    const recorded = lines.find(
      (line) => line.max_per_person !== undefined && isLineOf(line, extra),
    );
    return recorded ? { ...extra, max_per_person: recorded.max_per_person } : extra;
  });
}

/**
 * Card #802: marks the booked hotel upgrades, as `extras_selection` recorded them, with their
 * hotel and a maximum of one per person.
 */
export function withRecordedUpgrade<T extends BookedExtraAssignment>(
  extras: T[],
  selection: unknown,
): T[] {
  const lines = (Array.isArray(selection) ? selection : []) as SelectionLine[];
  return extras.map((extra) => {
    const line = lines.find((candidate) => isUpgradeExtra(candidate) && isLineOf(candidate, extra));
    if (!line) {
      return extra;
    }
    const { category, trip_accommodation_id } = line;
    return { ...extra, category, trip_accommodation_id, max_per_person: 1 };
  });
}

export function changeQuantity(
  quantities: ExtraQuantities,
  change: {
    extraCode: string;
    pilgrimId: string;
    delta: 1 | -1;
    bookedQuantity: number;
    maxPerPerson?: number | null;
  },
): ExtraQuantities {
  const current = quantities[change.extraCode] ?? {};
  const previous = current[change.pilgrimId] ?? 0;
  const remaining = remainingToAssign(change.bookedQuantity, current);
  const next = previous + change.delta;
  const isFull =
    remaining <= 0 || !canAssignMore({ max_per_person: change.maxPerPerson }, previous);
  if (next < 0 || (change.delta > 0 && isFull)) {
    return quantities;
  }
  return { ...quantities, [change.extraCode]: { ...current, [change.pilgrimId]: next } };
}

/** Codes of the extras whose entered total differs from the booked quantity. */
export function findIncompleteExtras(
  extras: BookedExtraAssignment[],
  quantities: ExtraQuantities,
): string[] {
  return extras
    .filter((extra) => remainingToAssign(extra.booked_quantity, quantities[extra.extra_code]) !== 0)
    .map((extra) => extra.extra_code);
}

export function buildAssignmentPayloads(
  extras: BookedExtraAssignment[],
  quantities: ExtraQuantities,
): ExtraAssignmentPayload[] {
  return extras.map((extra) => ({
    extra_code: extra.extra_code,
    assignments: Object.entries(quantities[extra.extra_code] ?? {})
      .filter(([, quantity]) => quantity > 0)
      .map(([bookingPilgrimId, quantity]) => ({
        booking_pilgrim_id: bookingPilgrimId,
        quantity,
      })),
  }));
}

export const EXTRAS_ERROR_CODES = [
  'BOOKING_NOT_FOUND',
  'BOOKING_CANCELLED',
  'COMPLETION_TOKEN_INVALID',
  'EXTRAS_ASSIGNMENT_FORBIDDEN',
  'EXTRAS_ASSIGNMENT_LOCKED',
  'EXTRA_NOT_IN_BOOKING',
  'EXTRA_MAX_PER_PERSON',
  // Card #802: placeholder, to be confirmed against backend card UPGR4.
  'EXTRA_PILGRIM_WITHOUT_BED',
  'EXTRA_QUANTITY_EXCEEDED',
  'INVALID_ASSIGNMENTS',
  'INVALID_QUANTITY',
  'DUPLICATE_PILGRIM',
  'PILGRIM_NOT_IN_BOOKING',
  'QUANTITY_SUM_MISMATCH',
  'BOOKING_EXTRAS_UNASSIGNED',
] as const satisfies readonly ApiErrorCode[];

/** PostgREST puts the backend code in `message`; anything else is not ours. */
export function extractExtrasErrorCode(rpcMessage: string | undefined): ApiErrorCode | null {
  if (!rpcMessage) {
    return null;
  }
  return EXTRAS_ERROR_CODES.find((code) => rpcMessage.includes(code)) ?? null;
}
