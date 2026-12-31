import { describe, expect, it } from 'vitest';

import { parseAmount } from '@/lib/utils/amount-input';

// An amount as a person types it: a Dutch or an English decimal mark, with or without grouping.

describe('parseAmount', () => {
  it.each([
    ['49096', 49096],
    ['49096,87', 49096.87],
    ['49096.87', 49096.87],
    ['49.096,87', 49096.87],
    ['49,096.87', 49096.87],
    ['49.096', 49096],
    ['1.234.567,5', 1234567.5],
    [' 6 208 ', 6208],
    ['0,50', 0.5],
  ])('reads %s', (text, value) => {
    expect(parseAmount(text)).toBe(value);
  });

  it.each(['', 'abc', '-5', '12,345,6', '1,2,3', '€ 5', '5.', '1.23,4'])('refuses %j', (text) => {
    expect(parseAmount(text)).toBeNaN();
  });
});
