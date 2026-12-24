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

function quantityOf(quantities: Array<{ code: string; quantity: number }>, code: string): number {
  return quantities
    .filter((line) => line.code === code)
    .reduce((sum, line) => sum + line.quantity, 0);
}

/**
 * Card #812: the names of the upgrades that go to only part of the persons with a bed. An upgrade
 * is held for everyone with a bed or by nobody; the lines of one upgrade count together. More than
 * the persons with a bed is `stayUpgradeOverflow`'s refusal.
 */
export function partialUpgrades(
  offers: UpgradeOfferLike[],
  quantities: Array<{ code: string; quantity: number }>,
  personsWithBed: number,
): string[] {
  return upgradeOffersOf(offers)
    .filter((offer) => {
      const held = quantityOf(quantities, offer.code);
      return held > 0 && held < personsWithBed;
    })
    .map((offer) => offer.name);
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

/** The hotels a person books for this stay: the held upgrade hotels, else the standard hotel. */
function bookedHotels(stay: Stay[], personKey: string, held: Quantity): string[] {
  const upgrades = stay.filter((offer) => held(personKey, offer.code) > 0);
  return upgrades.length > 0
    ? upgrades.map((offer) => offer.upgrade.hotel_id)
    : [stay[0].upgrade.standard_hotel_id];
}

/**
 * Who loses the room in which city: the hotel they book for that stay changes and their room is
 * in another hotel of the stay than the new one (the backend keeps a room in the new one).
 */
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
    const sleepsElsewhere = ({ key, assignedHotelIds = [] }: AssignedPerson) => {
      const booked = bookedHotels(stay, key, after);
      return assignedHotelIds.some((id) => hotels.includes(id) && !booked.includes(id));
    };
    return persons
      .filter((person) => changed(person.key))
      .filter(sleepsElsewhere)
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
