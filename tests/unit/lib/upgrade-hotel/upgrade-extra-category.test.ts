import { describe, expect, it } from 'vitest';

import {
  applyExtraCategory,
  EXTRA_CATEGORY_OPTIONS,
  hasFixedMaxPerPerson,
  isBookableExtra,
  isUpgradeExtra,
  resolveMaxPerPerson,
  upgradeExtrasHaveHotel,
  withExplicitMaxPerPerson,
} from '@/lib/booking-settings/booking-categories';

describe('extra category Hotel-upgrade (card #801)', () => {
  it('is offered as a category', () => {
    expect(EXTRA_CATEGORY_OPTIONS).toContainEqual({
      value: 'hotel_upgrade',
      label: 'Hotel-upgrade',
    });
  });

  it('fixes the maximum per person at 1', () => {
    expect(applyExtraCategory({}, 'hotel_upgrade').max_per_person).toBe(1);
    expect(resolveMaxPerPerson({ category: 'hotel_upgrade', max_per_person: null })).toBe(1);
    expect(
      withExplicitMaxPerPerson({ category: 'hotel_upgrade', max_per_person: null }).max_per_person,
    ).toBe(1);
    expect(hasFixedMaxPerPerson({ category: 'hotel_upgrade' })).toBe(true);
    expect(hasFixedMaxPerPerson({ category: 'dinner' })).toBe(false);
  });

  it('is not bookable without an upgrade hotel', () => {
    expect(isUpgradeExtra({ category: 'hotel_upgrade' })).toBe(true);
    expect(isBookableExtra({ category: 'hotel_upgrade' })).toBe(false);
    expect(isBookableExtra({ category: 'hotel_upgrade', trip_accommodation_id: 'a' })).toBe(true);
    expect(isBookableExtra({ category: 'dinner' })).toBe(true);
    expect(isBookableExtra({})).toBe(true);
  });

  it('requires an existing upgrade hotel on every upgrade extra of a trip', () => {
    const upgrade = { category: 'hotel_upgrade', trip_accommodation_id: 'address' };
    expect(upgradeExtrasHaveHotel([upgrade, { category: 'dinner' }], ['address'])).toBe(true);
    expect(upgradeExtrasHaveHotel([upgrade], ['other'])).toBe(false);
    expect(upgradeExtrasHaveHotel([{ category: 'hotel_upgrade' }], ['address'])).toBe(false);
  });
});

describe('the price type of a hotel upgrade', () => {
  it('is saved per person, also when another one was stored', () => {
    const extra = { category: 'hotel_upgrade', price_type: 'per_booking' };

    expect(withExplicitMaxPerPerson(extra)).toMatchObject({
      price_type: 'per_person',
      max_per_person: 1,
    });
  });

  it('stays as it is on another extra', () => {
    const extra = { category: 'other', price_type: 'per_booking' };

    expect(withExplicitMaxPerPerson(extra).price_type).toBe('per_booking');
  });
});
