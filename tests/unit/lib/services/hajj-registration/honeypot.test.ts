import { describe, expect, it } from 'vitest';

import { honeypotRegistrationNumber } from '@/lib/services/hajj-registration/honeypot';

describe('honeypotRegistrationNumber', () => {
  it('looks like a real number: HAJJ-<year of the start date>-<5 digits>', () => {
    expect(honeypotRegistrationNumber('2027-05-01')).toMatch(/^HAJJ-2027-\d{5}$/);
    expect(honeypotRegistrationNumber('2028-04-20')).toMatch(/^HAJJ-2028-\d{5}$/);
  });
});
