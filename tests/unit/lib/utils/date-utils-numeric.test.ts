import { describe, expect, it } from 'vitest';

import { formatDateNumericDutch } from '@/lib/utils/date-utils';

describe('formatDateNumericDutch', () => {
  it('zero pads day and month of a date-only value', () => {
    expect(formatDateNumericDutch('1990-01-01')).toBe('01-01-1990');
  });

  it('keeps a date-only value on its calendar day regardless of timezone', () => {
    expect(formatDateNumericDutch('2026-12-31')).toBe('31-12-2026');
  });

  it('uses the Amsterdam calendar day for a full timestamp', () => {
    expect(formatDateNumericDutch('2026-03-11T23:30:00Z')).toBe('12-03-2026');
  });

  it('uses a 4-digit year', () => {
    expect(formatDateNumericDutch(new Date('2026-10-05T12:00:00Z'))).toBe('05-10-2026');
  });

  it.each([null, undefined, '', 'not a date'])('returns an empty string for %s', (value) => {
    expect(formatDateNumericDutch(value)).toBe('');
  });
});
