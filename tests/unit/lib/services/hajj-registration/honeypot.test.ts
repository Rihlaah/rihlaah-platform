import { describe, expect, it } from 'vitest';

import { honeypotRegistrationNumber } from '@/lib/services/hajj-registration/honeypot';

describe('honeypotRegistrationNumber', () => {
  it('looks like a real number: HAJ-<year>-<month of the start date>-<4 digits>', () => {
    expect(honeypotRegistrationNumber('2027-05-01')).toMatch(/^HAJ-2027-05-\d{4}$/);
    expect(honeypotRegistrationNumber('2028-04-20')).toMatch(/^HAJ-2028-04-\d{4}$/);
  });
});
