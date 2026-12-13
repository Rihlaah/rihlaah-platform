import { toCents } from './amendment-money';

import type { PricingContext } from './amendment-context';
import type {
  AmendmentIssue,
  AmendmentPerson,
  ExtraHolding,
  PersonRoom,
  RoomSelectionLine,
} from './amendment-types';

export function mainBookerErrors(
  persons: AmendmentPerson[],
  mainBookerKey: string | null,
): AmendmentIssue[] {
  const mainBooker = persons.find((person) => person.key === mainBookerKey);
  if (!mainBooker) {
    return [{ code: 'MAIN_BOOKER_REQUIRED' }];
  }
  return mainBooker.email?.trim() ? [] : [{ code: 'MAIN_BOOKER_EMAIL_REQUIRED' }];
}

/** Booked room places of all persons must equal the room_selection quantities. */
export function roomPlacesErrors(
  persons: AmendmentPerson[],
  roomSelection: RoomSelectionLine[],
): AmendmentIssue[] {
  const needed = persons.reduce((total, person) => total + Math.max(person.roomPlaces, 0), 0);
  const booked = roomSelection.reduce((total, line) => total + line.quantity, 0);
  return needed === booked ? [] : [{ code: 'ROOM_PLACES_MISMATCH' }];
}

function sameRoom(left: PersonRoom | null, right: PersonRoom | null): boolean {
  if (!left || !right) {
    return left === right;
  }
  return (
    left.roomTypeCountId === right.roomTypeCountId &&
    toCents(left.unitPrice) === toCents(right.unitPrice)
  );
}

function holdingsSignature(holdings: ExtraHolding[]): string {
  return holdings
    .flatMap((holding) =>
      holding.chunks.map(
        (chunk) =>
          `${holding.ownerKey}|${holding.extraCode}|${chunk.quantity}|${toCents(chunk.unitPrice)}`,
      ),
    )
    .sort()
    .join(';');
}

function discountChanges(context: PricingContext): boolean {
  const { action } = context.request.discount;
  const { booking } = context;
  if (action === 'apply' || action === 'replace') {
    return true;
  }
  return action === 'remove' && Boolean(booking.discountCode || booking.discountAmount > 0);
}

function mainBookerChanges(context: PricingContext, mainBookerKey: string | null): boolean {
  const current = context.booking.persons.find((row) => row.type === 'main')?.id ?? null;
  return mainBookerKey !== current;
}

/** NO_CHANGES when the request leaves trip, persons, rooms, extras and discount as they are. */
export function noChangesErrors(input: {
  context: PricingContext;
  persons: AmendmentPerson[];
  mainBookerKey: string | null;
  holdings: { before: ExtraHolding[]; after: ExtraHolding[] };
}): AmendmentIssue[] {
  const { context, persons, holdings } = input;
  const { request } = context;
  const changed =
    context.tripChanged ||
    request.add.length + request.remove.length + request.replace.length > 0 ||
    persons.some((person) => !sameRoom(person.oldRoom, person.room)) ||
    holdingsSignature(holdings.before) !== holdingsSignature(holdings.after) ||
    discountChanges(context) ||
    mainBookerChanges(context, input.mainBookerKey);
  return changed ? [] : [{ code: 'NO_CHANGES' }];
}
