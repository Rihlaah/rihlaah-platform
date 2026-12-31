import { describe, expect, it } from 'vitest';

import {
  storedDateOf,
  typedDateOf,
  withDateDashes,
} from '@/lib/services/hajj-package/page/package-typed-dates';

describe('a date typed as dd-mm-jjjj', () => {
  it.each([
    ['14-03-1984', '1984-03-14'],
    ['1/2/2000', '2000-02-01'],
    ['31-02-2000', '31-02-2000'],
    ['14-03', '14-03'],
    ['', ''],
  ])('%s is held as %s', (typed, held) => {
    expect(storedDateOf(typed)).toBe(held);
  });

  it('is shown again the way it is typed', () => {
    expect(typedDateOf('1984-03-14')).toBe('14-03-1984');
    expect(typedDateOf('14-03')).toBe('14-03');
    expect(typedDateOf('')).toBe('');
  });

  it('gets its dashes while digits are typed, not while they are deleted', () => {
    expect(withDateDashes('140')).toBe('14-0');
    expect(withDateDashes('14031984')).toBe('14-03-1984');
    expect(withDateDashes('14-031')).toBe('14-03-1');
    expect(withDateDashes('1403', 'deleteContentBackward')).toBe('1403');
    expect(withDateDashes('1/2/2000')).toBe('1/2/2000');
  });
});
