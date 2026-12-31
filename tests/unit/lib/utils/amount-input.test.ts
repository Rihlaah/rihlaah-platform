import { describe, expect, it } from 'vitest';

import { parseAmount } from '@/lib/utils/amount-input';

// An amount as a person types it: a Dutch or an English decimal mark, with or without grouping.

const WHOLE = 49096;
const WITH_CENTS = 49096.87;
const MILLIONS = 1234567.5;
const FLIGHT_PRICE = 6208;
const HALF = 0.5;

describe('parseAmount', () => {
  it.each([
    ['49096', WHOLE],
    ['49096,87', WITH_CENTS],
    ['49096.87', WITH_CENTS],
    ['49.096,87', WITH_CENTS],
    ['49,096.87', WITH_CENTS],
    ['49.096', WHOLE],
    ['1.234.567,5', MILLIONS],
    [' 6 208 ', FLIGHT_PRICE],
    ['0,50', HALF],
  ])('reads %s', (text, value) => {
    expect(parseAmount(text)).toBe(value);
  });

  it.each(['', 'abc', '-5', '12,345,6', '1,2,3', '€ 5', '5.', '1.23,4'])('refuses %j', (text) => {
    expect(parseAmount(text)).toBeNaN();
  });
});
