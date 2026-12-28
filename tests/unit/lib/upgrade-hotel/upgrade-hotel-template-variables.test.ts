import { describe, expect, it } from 'vitest';

import { resolveTripTemplate } from '@/lib/utils/template-utils';

const stay = {
  city: 'Mekka',
  check_in_date: '2027-02-18',
  check_out_date: '2027-02-23',
};
// The upgrade hotel is listed first: the database does not order hotels of one stay.
const accommodations = [
  { ...stay, hotel_name: 'The Address', upgrade_of_id: 'voco' },
  { ...stay, hotel_name: 'VOCO', upgrade_of_id: null },
];

describe('template variables with an upgrade hotel (card #801)', () => {
  it('uses the standard hotel only', () => {
    const text = resolveTripTemplate({
      template: '{{hotel_mekka}} {{nachten_mekka}}',
      trip: {},
      accommodations,
    });

    expect(text).toBe('VOCO 5');
  });
});
