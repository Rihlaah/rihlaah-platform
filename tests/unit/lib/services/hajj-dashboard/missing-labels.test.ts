import { describe, expect, it } from 'vitest';

import { missingKeyOf } from '@/lib/services/hajj-dashboard/missing-labels';

// Card #771: what the database says is missing, as a message key.

describe('missingKeyOf', () => {
  it.each([
    [{ code: 'DUPLICATE_PILGRIM', person_id: 'p1' }, 'duplicatePilgrim'],
    [{ code: 'PACKAGE_TRIP_MISSING' }, 'packageTrip'],
    [{ code: 'PERSON_FIELD_MISSING', field: 'photo', person_id: 'p1' }, 'photo'],
    [{ code: 'SOMETHING_NEW' }, 'other'],
    [{ code: 'PERSON_FIELD_MISSING', field: 'shoe_size' }, 'other'],
  ])('names %o as %s', (item, key) => {
    expect(missingKeyOf(item)).toBe(key);
  });
});
