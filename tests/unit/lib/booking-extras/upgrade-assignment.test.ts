import { describe, expect, it } from 'vitest';

import {
  type BookedExtraAssignment,
  extractExtrasErrorCode,
  splitExtras,
  withRecordedUpgrade,
} from '@/lib/booking-extras/extras-assignment';
import { API_ERROR_CODES } from '@/lib/helpers/api-error';

// Card #802: a family of two adults and a baby; only the adults have a bed.
const PERSONS = 3;
const BEDS = 2;

function upgrade(booked: number, assigned = 0): BookedExtraAssignment {
  return {
    extra_code: 'up',
    extra_name: 'Upgrade',
    booked_quantity: booked,
    assigned_quantity: assigned,
    assignments: [],
    category: 'hotel_upgrade',
  };
}

describe('assigning a hotel upgrade (card #802)', () => {
  it('skips the question when everyone with a bed has the upgrade', () => {
    const extra = upgrade(BEDS, BEDS);

    expect(splitExtras([extra], PERSONS, BEDS)).toEqual({ manual: [], automatic: [extra] });
  });

  it('asks when only some persons with a bed have it', () => {
    const extra = upgrade(1);

    expect(splitExtras([extra], PERSONS, BEDS).manual).toEqual([extra]);
  });

  it('asks nothing of a link without a person with a bed', () => {
    expect(splitExtras([upgrade(1)], 1, 0)).toEqual({ manual: [], automatic: [] });
  });

  it('keeps counting every pilgrim for another extra', () => {
    const extra = { ...upgrade(BEDS, BEDS), category: 'dinner' };

    expect(splitExtras([extra], PERSONS, BEDS).manual).toEqual([extra]);
  });

  it('takes the category and the hotel from what the booking recorded', () => {
    const booked = { ...upgrade(1), category: undefined };
    const selection = [
      { extra_code: 'up', category: 'hotel_upgrade', trip_accommodation_id: 'address' },
    ];

    expect(withRecordedUpgrade([booked], selection)).toEqual([
      { ...booked, category: 'hotel_upgrade', trip_accommodation_id: 'address', max_per_person: 1 },
    ]);
  });

  it('leaves another extra as recorded', () => {
    const booked = { ...upgrade(1), category: undefined };

    expect(withRecordedUpgrade([booked], [{ extra_code: 'up', category: 'dinner' }])).toEqual([
      booked,
    ]);
    expect(withRecordedUpgrade([booked], null)).toEqual([booked]);
  });
});

describe('a refused upgrade (card #802)', () => {
  it('reads the placeholder code of the database and words it in Dutch', () => {
    const code = extractExtrasErrorCode('EXTRA_PILGRIM_WITHOUT_BED');

    expect(code).toBe('EXTRA_PILGRIM_WITHOUT_BED');
    expect(code && API_ERROR_CODES[code].message).toContain('bed');
  });
});
