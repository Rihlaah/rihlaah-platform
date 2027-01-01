import { describe, expect, it } from 'vitest';

import { resolveTripTemplate } from '@/lib/utils/template-utils';

// Card #854: the night counts of a text template include the night of arrival.

const medina = {
  city: 'Medina',
  check_in_date: '2027-01-11',
  check_out_date: '2027-01-14',
};

const nightsIn = (accommodation: typeof medina & { first_night_date?: string | null }) =>
  resolveTripTemplate({
    template: '{{nachten_medina}}',
    trip: {},
    accommodations: [accommodation],
    flights: [],
    extras: [],
  });

describe('template night counts', () => {
  it('counts from the first hotel night', () => {
    expect(nightsIn({ ...medina, first_night_date: '2027-01-10' })).toBe('4');
  });

  it('counts from the check-in date for a stay without its own first night', () => {
    expect(nightsIn({ ...medina, first_night_date: null })).toBe('3');
  });
});
