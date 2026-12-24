import { buildPricingContext, type PricingContext } from './amendment-context';
import { priceDiscount } from './amendment-discount';
import { applyExtrasChanges, type ExtrasResult } from './amendment-extras';
import { buildPreviewLines } from './amendment-lines';
import { roundMoney } from './amendment-money';
import { buildAmendmentPersons, type PersonsResult } from './amendment-persons';
import { assignRooms, buildRoomSelection, type RoomsResult } from './amendment-rooms';
import {
  buildExtrasSelection,
  buildTravelersSelection,
  computeAmounts,
} from './amendment-selections';
import { roomReleaseWarnings, upgradeErrors, withUpgradeHotels } from './amendment-upgrades';
import { mainBookerErrors, noChangesErrors, roomPlacesErrors } from './amendment-validation';

import type {
  AmendmentBooking,
  AmendmentChanges,
  AmendmentIssue,
  AmendmentPerson,
  AmendmentPricing,
  RoomSelectionLine,
} from './amendment-types';

function roomChanged(person: AmendmentPerson, context: PricingContext): boolean {
  if (!person.oldRoom) {
    return false;
  }
  return context.tripChanged || person.room?.roomTypeCountId !== person.oldRoom.roomTypeCountId;
}

/** Persons whose room assignment on the current trip is deleted by the change. */
function roomAssignmentWarnings(persons: AmendmentPerson[], context: PricingContext) {
  const assigned = new Set(context.booking.assignedPilgrimIds);
  const lost = persons
    .filter((person) => person.pilgrimId && assigned.has(person.pilgrimId))
    .filter((person) => roomChanged(person, context))
    .map((person) => person.name);
  return lost.length > 0 ? [{ code: 'ROOM_ASSIGNMENT_LOST', persons: lost }] : [];
}

function validationErrors(input: {
  context: PricingContext;
  people: PersonsResult;
  rooms: RoomsResult;
  extras: ExtrasResult;
  roomSelection: RoomSelectionLine[];
}): AmendmentIssue[] {
  const { context, people, rooms, extras } = input;
  const roomErrors =
    rooms.errors.length > 0 ? rooms.errors : roomPlacesErrors(rooms.persons, input.roomSelection);
  return [
    ...people.errors,
    ...roomErrors,
    ...extras.errors,
    ...upgradeErrors(extras.holdings, rooms.persons, context.offer.extras),
    ...mainBookerErrors(rooms.persons, people.mainBookerKey),
    ...noChangesErrors({
      context,
      persons: rooms.persons,
      mainBookerKey: people.mainBookerKey,
      holdings: { before: extras.oldHoldings, after: extras.holdings },
    }),
  ];
}

function selectionsFor(context: PricingContext, rooms: RoomsResult, extras: ExtrasResult) {
  const roomSelection = buildRoomSelection(rooms.persons, context.booking.roomSelection);
  const extrasSelection = withUpgradeHotels(
    buildExtrasSelection(extras.holdings, context.booking.extrasSelection),
    context.offer.extras,
  );
  const amounts = computeAmounts({
    persons: rooms.persons,
    roomSelection,
    extrasSelection,
    context,
  });
  return { roomSelection, extrasSelection, amounts };
}

/**
 * Card #645: prices an amendment without any I/O. Existing parts keep their
 * booking-time price, new parts get the current price; on a trip change
 * everything is priced at the new trip. `deposit_amount` never changes. An
 * `apply`/`replace` discount comes back pending (see settleDiscountDecision).
 */
export function priceAmendment(
  booking: AmendmentBooking,
  changes: AmendmentChanges,
): AmendmentPricing {
  const context = buildPricingContext(booking, changes);
  const people = buildAmendmentPersons(context);
  const rooms = assignRooms(people.persons, context);
  const extras = applyExtrasChanges(context, { persons: rooms.persons, removed: people.removed });
  const { roomSelection, extrasSelection, amounts } = selectionsFor(context, rooms, extras);
  const discountStep = priceDiscount(context, amounts.grossAmount, rooms.persons.length);
  return {
    bookingId: booking.id,
    expectedVersion: changes.request.expected_version,
    request: changes.request,
    oldTrip: changes.currentTrip.trip,
    newTrip: context.tripChanged ? context.offer.trip : null,
    persons: rooms.persons,
    removedPersons: people.removed,
    mainBookerKey: people.mainBookerKey,
    roomSelection,
    extrasSelection,
    travelersSelection: buildTravelersSelection(rooms.persons),
    oldExtraHoldings: extras.oldHoldings,
    extraHoldings: extras.holdings,
    amounts,
    pax: rooms.persons.length,
    discount: discountStep.discount,
    existingFeesAmount: roundMoney(booking.amendmentFeesAmount),
    oldTotal: booking.totalAmount,
    depositAmount: booking.depositAmount,
    lines: buildPreviewLines({
      context,
      persons: rooms.persons,
      removed: people.removed,
      holdings: { before: extras.oldHoldings, after: extras.holdings },
    }),
    roomTypeSuggestions: rooms.suggestions,
    warnings: [
      ...roomAssignmentWarnings(rooms.persons, context),
      ...extras.warnings,
      ...(context.tripChanged ? [] : roomReleaseWarnings(context, rooms.persons, extras)),
      ...discountStep.warnings,
    ],
    errors: validationErrors({ context, people, rooms, extras, roomSelection }),
  };
}

/** gross − discount + the booking's amendment fees so far (D1 / B18). */
export function amendmentNewTotal(pricing: AmendmentPricing): number {
  return roundMoney(
    pricing.amounts.grossAmount - pricing.discount.amount + pricing.existingFeesAmount,
  );
}
