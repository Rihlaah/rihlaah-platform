import { describe, expect, it } from 'vitest';

import { missingKeyOf } from '@/lib/services/hajj-dashboard/missing-labels';

// Card #771: what the database says is missing, as a message key.

describe('missingKeyOf', () => {
  it.each([
    ['DUPLICATE_PILGRIM', null, 'duplicatePilgrim'],
    ['PACKAGE_TRIP_MISSING', null, 'packageTrip'],
    ['PERSON_FIELD_MISSING', 'photo', 'photo'],
    ['SOMETHING_NEW', null, 'other'],
    ['PERSON_FIELD_MISSING', 'shoe_size', 'other'],
  ])('names %s of %s as %s', (code, field, key) => {
    expect(missingKeyOf({ code, field })).toBe(key);
  });
});
