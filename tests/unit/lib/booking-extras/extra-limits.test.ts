import { describe, expect, it } from 'vitest';

import {
  canAddExtra,
  canSelectUpgrade,
  countAllPersons,
  countExtraPersons,
  stepExtraSelection,
  syncExtraSelection,
  upgradeToggleDelta,
} from '@/lib/booking-extras/extra-limits';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import { calculateExtrasTotal } from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

const EXTRAS: Record<string, { category: string; max_per_person?: number | null }> = {
  dinner: { category: 'dinner' },
  suitcase: { category: 'baggage' },
};
const findExtra = (key: string) => EXTRAS[key] ?? null;

const MANY = 9;
const EXPECTED_TRAVELLERS = 3;

const persons = (count: number) => ({ all: count, withBed: count });

describe('extra limits on the booking page (card #795)', () => {
  it('counts every traveller', () => {
    expect(countAllPersons({ Volwassenen: 2, "Baby's": 1 })).toBe(EXPECTED_TRAVELLERS);
  });

  it('stops the plus button at max x persons', () => {
    expect(canAddExtra(EXTRAS.dinner, 1, persons(2))).toBe(true);
    expect(canAddExtra(EXTRAS.dinner, 2, persons(2))).toBe(false);
    expect(canAddExtra(EXTRAS.suitcase, MANY, persons(2))).toBe(true);
  });

  it('does not step past the maximum', () => {
    const change = { findExtra, persons: persons(2) };
    expect(stepExtraSelection({ dinner: 2 }, { ...change, key: 'dinner', delta: 1 })).toEqual({
      dinner: 2,
    });
    expect(stepExtraSelection({}, { ...change, key: 'suitcase', delta: 4 })).toEqual({
      suitcase: 4,
    });
    expect(stepExtraSelection({ dinner: 0 }, { ...change, key: 'dinner', delta: -1 })).toEqual({
      dinner: 0,
    });
  });

  it('lowers the chosen quantity when a person is removed', () => {
    const selected = { dinner: 2, suitcase: 4 };
    expect(syncExtraSelection(selected, findExtra, persons(1))).toEqual({
      dinner: 1,
      suitcase: 4,
    });
    expect(syncExtraSelection(selected, findExtra, persons(2))).toBe(selected);
  });
});

describe('the upgrade limit (card #802): persons with a bed', () => {
  const upgrade = { category: 'hotel_upgrade', trip_accommodation_id: 'address' };
  const family = countExtraPersons({ Volwassenen: 2, "Baby's": 1 }, DEFAULT_PERSON_TYPES);

  it('counts a baby as a person but not as a bed', () => {
    expect(family).toEqual({ all: 3, withBed: 2 });
  });

  it('stops the upgrade at the persons with a bed', () => {
    expect(canAddExtra(upgrade, 1, family)).toBe(true);
    expect(canAddExtra(upgrade, 2, family)).toBe(false);
  });

  it('keeps counting every person for other extras', () => {
    expect(canAddExtra(EXTRAS.dinner, 2, family)).toBe(true);
  });

  it('lowers the upgrade when a bed disappears', () => {
    const lookup = () => upgrade;
    expect(syncExtraSelection({ upgrade: 3 }, lookup, family)).toEqual({ upgrade: 2 });
  });
});

describe('the hotel upgrade is for the whole booking (card #811)', () => {
  const PRICE = 600;
  const BEDS = 3;
  const BEDS_WITH_ADDED_ADULT = 4;
  const upgradeExtra = {
    name: 'Upgrade',
    category: 'hotel_upgrade',
    trip_accommodation_id: 'address',
    upgrade_stay_id: 'voco',
    price_per_person: PRICE,
  };
  const sameStayExtra = {
    name: 'Fairmont',
    category: 'hotel_upgrade',
    trip_accommodation_id: 'fairmont',
    upgrade_stay_id: 'voco',
    price_per_person: PRICE,
  };
  const otherStayExtra = {
    name: 'Anwar',
    category: 'hotel_upgrade',
    trip_accommodation_id: 'anwar',
    upgrade_stay_id: 'madinah',
    price_per_person: PRICE,
  };
  const baggage = { name: 'Koffer', category: 'baggage', price_per_person: 50 };
  const extras = [upgradeExtra, sameStayExtra, otherStayExtra, baggage];
  const [UPGRADE, SAME_STAY, OTHER_STAY, BAGGAGE] = [
    'extra-0-Upgrade',
    'extra-1-Fairmont',
    'extra-2-Anwar',
    'extra-3-Koffer',
  ];
  const lookup = (key: string) =>
    extras.find((extra, index) => key === `extra-${index}-${extra.name}`) ?? null;
  const personsOf = (travelers: Record<string, number>) =>
    countExtraPersons(travelers, DEFAULT_PERSON_TYPES);
  const family = personsOf({ Volwassenen: 2, Kinderen: 1, "Baby's": 1 });
  const totalOf = (selected: Record<string, number>) => calculateExtrasTotal(selected, extras);

  function tick(selected: Record<string, number>, key: string, persons = family) {
    const delta = upgradeToggleDelta(selected[key] ?? 0, persons);
    return stepExtraSelection(selected, { key, delta, findExtra: lookup, persons });
  }

  it('sets the quantity to the persons with a bed when it is selected', () => {
    const selected = tick({}, UPGRADE);

    expect(selected).toEqual({ [UPGRADE]: BEDS });
    expect(totalOf(selected)).toBe(BEDS * PRICE);
  });

  it('follows the persons with a bed up and down', () => {
    const selected = { [UPGRADE]: BEDS };
    const fourAdults = personsOf({ Volwassenen: 3, Kinderen: 1, "Baby's": 1 });
    const two = personsOf({ Volwassenen: 1, Kinderen: 1, "Baby's": 1 });

    const raised = syncExtraSelection(selected, lookup, fourAdults);
    expect(raised).toEqual({ [UPGRADE]: BEDS_WITH_ADDED_ADULT });
    expect(totalOf(raised)).toBe(BEDS_WITH_ADDED_ADULT * PRICE);
    const lowered = syncExtraSelection(raised, lookup, two);
    expect(lowered).toEqual({ [UPGRADE]: 2 });
    expect(totalOf(lowered)).toBe(2 * PRICE);
  });

  it('changes nothing when a baby without a bed is added', () => {
    const selected = { [UPGRADE]: BEDS };
    const withTwoBabies = personsOf({ Volwassenen: 2, Kinderen: 1, "Baby's": 2 });

    expect(syncExtraSelection(selected, lookup, withTwoBabies)).toBe(selected);
  });

  it('does not select an upgrade that was off when persons are added', () => {
    const selected = { [UPGRADE]: 0 };

    expect(syncExtraSelection(selected, lookup, personsOf({ Volwassenen: 5 }))).toBe(selected);
  });

  it('switches off when it is unticked', () => {
    const selected = tick({ [UPGRADE]: BEDS }, UPGRADE);

    expect(selected).toEqual({ [UPGRADE]: 0 });
    expect(totalOf(selected)).toBe(0);
  });

  it('switches off when the last person with a bed is removed', () => {
    const onlyBabies = personsOf({ Volwassenen: 0, Kinderen: 0, "Baby's": 1 });

    expect(syncExtraSelection({ [UPGRADE]: BEDS }, lookup, onlyBabies)).toEqual({ [UPGRADE]: 0 });
  });

  it('cannot be selected without a person with a bed', () => {
    const onlyBabies = personsOf({ Volwassenen: 0, "Baby's": 1 });

    expect(canSelectUpgrade(onlyBabies)).toBe(false);
    expect(canSelectUpgrade(family)).toBe(true);
    expect(tick({}, UPGRADE, onlyBabies)).toEqual({ [UPGRADE]: 0 });
  });

  it('turns any step of an upgrade into on (the persons with a bed) or off', () => {
    const change = { key: UPGRADE, findExtra: lookup, persons: family };

    expect(stepExtraSelection({}, { ...change, delta: 1 })).toEqual({ [UPGRADE]: BEDS });
    expect(stepExtraSelection({ [UPGRADE]: BEDS }, { ...change, delta: -1 })).toEqual({
      [UPGRADE]: 0,
    });
  });

  it('switches the first upgrade off when a second hotel of the same stay is selected', () => {
    const selected = tick({ [UPGRADE]: BEDS }, SAME_STAY);

    expect(selected).toEqual({ [UPGRADE]: 0, [SAME_STAY]: BEDS });
  });

  it('keeps an upgrade of another stay and other extras when one is selected', () => {
    const selected = tick({ [UPGRADE]: 3, [OTHER_STAY]: BEDS, [BAGGAGE]: 2 }, SAME_STAY);

    expect(selected).toEqual({ [UPGRADE]: 0, [OTHER_STAY]: BEDS, [BAGGAGE]: 2, [SAME_STAY]: BEDS });
  });

  it('leaves another extra with its counter and its maximum per person', () => {
    const change = { key: BAGGAGE, findExtra: lookup, persons: family };
    const raised = stepExtraSelection({ [BAGGAGE]: 1 }, { ...change, delta: 1 });

    expect(raised).toEqual({ [BAGGAGE]: 2 });
    expect(syncExtraSelection(raised, lookup, personsOf({ Volwassenen: 5 }))).toBe(raised);
    expect(canAddExtra(baggage, MANY, family)).toBe(true);
  });
});
