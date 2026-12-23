/** Card #804: what the amendment pricer checks and records for hotel upgrades. */

import { stayUpgradeOverflow, upgradeOffersOf } from '@/lib/booking-amendment/upgrade-rules';
import { UPGRADE_CATEGORY } from '@/lib/booking-settings/booking-categories';

import { holdingQuantity } from './amendment-extra-holdings';

import type {
  AmendmentIssue,
  AmendmentPerson,
  ExtraHolding,
  ExtraOffer,
  ExtrasSelectionLine,
} from './amendment-types';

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
  const overflow = stayUpgradeOverflow(
    offers,
    holdings.map((holding) => ({ code: holding.extraCode, quantity: holdingQuantity(holding) })),
    persons.filter((person) => person.roomPlaces > 0).length,
  );
  return [
    ...(roomless.length > 0
      ? [{ code: 'HOTEL_UPGRADE_NEEDS_BED', persons: roomless.map((person) => person.name) }]
      : []),
    ...(overflow.length > 0 ? [{ code: 'EXTRA_QUANTITY_EXCEEDED', extras: overflow }] : []),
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
