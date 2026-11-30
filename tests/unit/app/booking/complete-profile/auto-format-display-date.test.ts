import { describe, expect, it } from 'vitest';

import { autoFormatDisplayDate } from '@/app/booking/complete-profile/ProfileFormFields';

describe('autoFormatDisplayDate', () => {
  it('inserts dashes while typing digits', () => {
    expect(autoFormatDisplayDate('1')).toBe('1');
    expect(autoFormatDisplayDate('12')).toBe('12');
    expect(autoFormatDisplayDate('123')).toBe('12-3');
    expect(autoFormatDisplayDate('12031990')).toBe('12-03-1990');
  });

  it('does not keep a trailing dash so backspace works', () => {
    expect(autoFormatDisplayDate('12-')).toBe('12');
  });

  it('ignores non-digits and extra digits', () => {
    expect(autoFormatDisplayDate('12/03/1990 99')).toBe('12-03-1990');
  });
});
