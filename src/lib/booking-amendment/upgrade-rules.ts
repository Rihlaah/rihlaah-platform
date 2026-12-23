/**
 * Card #804: the hotel upgrade rules of "Boeking wijzigen", used by the server pricer and by the
 * wizard. Pure.
 */

export interface UpgradeInfo {
  hotel_id: string;
  hotel_name: string;
  standard_hotel_id: string;
  city: string;
}

export interface UpgradeOfferLike {
  code: string;
  name: string;
  upgrade?: UpgradeInfo;
}

type Stay = UpgradeOfferLike & { upgrade: UpgradeInfo };

export function upgradeOffersOf<Offer extends UpgradeOfferLike>(offers: Offer[]) {
  return offers.filter((offer): offer is Offer & Stay => Boolean(offer.upgrade));
}

function byStay(offers: UpgradeOfferLike[]): Stay[][] {
  const stays = new Map<string, Stay[]>();
  for (const offer of upgradeOffersOf(offers)) {
    const id = offer.upgrade.standard_hotel_id;
    stays.set(id, [...(stays.get(id) ?? []), offer]);
  }
  return [...stays.values()];
}

/** The names of the upgrades of a stay that has more of them than persons with a bed. */
export function stayUpgradeOverflow(
  offers: UpgradeOfferLike[],
  quantities: Array<{ code: string; quantity: number }>,
  personsWithBed: number,
): string[] {
  return byStay(offers).flatMap((stay) => {
    const codes = new Set(stay.map((offer) => offer.code));
    const total = quantities
      .filter((line) => codes.has(line.code))
      .reduce((sum, line) => sum + line.quantity, 0);
    return total > personsWithBed ? [stay[0].name] : [];
  });
}

export interface AssignedPerson {
  key: string;
  name: string;
  /** The hotels in which this person has a room. */
  assignedHotelIds?: string[];
}

type Quantity = (ownerKey: string, code: string) => number;

export interface ReleasedRoom {
  name: string;
  city: string;
}

/** Who loses the room in which city, because their hotel for that stay changes. */
export function releasedRooms({
  persons,
  offers,
  before,
  after,
}: {
  persons: AssignedPerson[];
  offers: UpgradeOfferLike[];
  before: Quantity;
  after: Quantity;
}): ReleasedRoom[] {
  return byStay(offers).flatMap((stay) => {
    const hotels = stay.flatMap(({ upgrade }) => [upgrade.standard_hotel_id, upgrade.hotel_id]);
    const changed = (key: string) =>
      stay.some((offer) => before(key, offer.code) > 0 !== after(key, offer.code) > 0);
    return persons
      .filter((person) => person.assignedHotelIds?.some((id) => hotels.includes(id)))
      .filter((person) => changed(person.key))
      .map((person) => ({ name: person.name, city: stay[0].upgrade.city }));
  });
}

/** Each room type once; a row the booking already holds wins over its twin in another hotel. */
export function oncePerType<Row extends { id: string; room_type: string }>(
  rows: Row[],
  bookedIds: ReadonlySet<string>,
): Row[] {
  const chosen = new Map<string, Row>();
  for (const row of rows) {
    if (!chosen.has(row.room_type) || bookedIds.has(row.id)) {
      chosen.set(row.room_type, row);
    }
  }
  return [...chosen.values()];
}
