import { describe, expect, it } from 'vitest';

import { describeRegistrationWindow } from '@/lib/services/hajj-seasons/hajj-season-window-text';

// Card #683: the registration window as one Dutch line. Empty ends mean "no limit".

describe('describeRegistrationWindow', () => {
  it('says there is no limit when neither end is set', () => {
    expect(describeRegistrationWindow(null, null)).toBe('Geen begin- of einddatum');
  });

  it('names an open start, an open end and both', () => {
    expect(describeRegistrationWindow('2027-04-10T18:00', null)).toBe('Vanaf 10 april 2027 18:00');
    expect(describeRegistrationWindow(null, '2027-05-01T09:30')).toBe('Tot 1 mei 2027 09:30');
    expect(describeRegistrationWindow('2027-04-10T18:00', '2027-05-01T09:30')).toBe(
      '10 april 2027 18:00 – 1 mei 2027 09:30',
    );
  });
});
