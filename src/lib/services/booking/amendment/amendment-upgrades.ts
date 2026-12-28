/** Card #804: what the amendment pricer checks and records for hotel upgrades. */

import {
  partialUpgrades,
  releasedRooms,
  stayUpgradeOverflow,
  upgradeOffersOf,
} from '@/lib/booking-amendment/upgrade-rules';
import { UPGRADE_CATEGORY } from '@/lib/booking-settings/booking-categories';

import { holdingQuantity } from './amendment-extra-holdings';

import type { PricingContext } from './amendment-context';
import type {
  AmendmentIssue,
  AmendmentPerson,
  ExtraHolding,
  ExtraOffer,
  ExtrasSelectionLine,
} from './amendment-types';

/** Card #812: after the change every upgrade is held for everyone with a bed or by nobody. */
export function upgradeErrors(
  holdings: ExtraHolding[],
  persons: AmendmentPerson[],
  offers: ExtraOffer[],
): AmendmentIssue[] {
  const codes = new Set(upgradeOffersOf(offers).map((offer) => offer.code));
  const roomless = persons.filter(
    (person) =>
      person.roomPlaces <= 0 &&
      holdings.some((holding) => holding.ownerKey === person.key && codes.has(holding.extraCode)),
  );
  const quantities = holdings.map((holding) => ({
    code: holding.extraCode,
    quantity: holdingQuantity(holding),
  }));
  const personsWithBed = persons.filter((person) => person.roomPlaces > 0).length;
  const overflow = stayUpgradeOverflow(offers, quantities, personsWithBed);
  const partial = partialUpgrades(offers, quantities, personsWithBed);
  return [
    ...(roomless.length > 0
      ? [{ code: 'HOTEL_UPGRADE_NEEDS_BED', persons: roomless.map((person) => person.name) }]
      : []),
    ...(overflow.length > 0 ? [{ code: 'EXTRA_QUANTITY_EXCEEDED', extras: overflow }] : []),
    ...(partial.length > 0 ? [{ code: 'HOTEL_UPGRADE_WHOLE_BOOKING', extras: partial }] : []),
  ];
}

/** An upgrade line says which hotel it is, as the lines of a new booking do. */
export function withUpgradeHotels(
  lines: ExtrasSelectionLine[],
  offers: ExtraOffer[],
): ExtrasSelectionLine[] {
  const hotels = new Map(
    upgradeOffersOf(offers).map((offer) => [offer.code, offer.upgrade.hotel_id]),
  );
  return lines.map((line) => {
    const hotelId = line.trip_accommodation_id ?? hotels.get(line.extra_code);
    return hotelId ? { ...line, category: UPGRADE_CATEGORY, trip_accommodation_id: hotelId } : line;
  });
}

/** Card #804: the rooms that a changed upgrade frees. */
export function roomReleaseWarnings(
  context: PricingContext,
  persons: AmendmentPerson[],
  holdings: { oldHoldings: ExtraHolding[]; holdings: ExtraHolding[] },
): AmendmentIssue[] {
  const quantityIn = (list: ExtraHolding[]) => (ownerKey: string, code: string) =>
    list
      .filter((item) => item.ownerKey === ownerKey && item.extraCode === code)
      .reduce((total, item) => total + holdingQuantity(item), 0);
  const assigned = persons.map((person) => ({
    key: person.key,
    name: person.name,
    assignedHotelIds: context.booking.assignedHotels?.get(person.pilgrimId ?? ''),
  }));
  return releasedRooms({
    persons: assigned,
    offers: context.offer.extras,
    before: quantityIn(holdings.oldHoldings),
    after: quantityIn(holdings.holdings),
  }).map(({ name, city }) => ({ code: 'HOTEL_UPGRADE_ROOM_RELEASED', person: name, city }));
}
