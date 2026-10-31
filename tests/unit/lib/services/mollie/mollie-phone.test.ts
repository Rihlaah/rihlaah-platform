import { describe, expect, it } from 'vitest';

import { toMolliePhone } from '@/lib/services/mollie/mollie-phone';

describe('toMolliePhone', () => {
  it.each([
    ['0666627356', '+31666627356'],
    ['06 66 62 73 56', '+31666627356'],
    ['06-66627356', '+31666627356'],
    ['+31641287593', '+31641287593'],
    ['0031641287593', '+31641287593'],
    ['+32 470 12 34 56', '+32470123456'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(toMolliePhone(input)).toBe(expected);
  });

  it.each(['', 'abc', '123', '+0612345678'])('rejects %s', (input) => {
    expect(toMolliePhone(input)).toBeNull();
  });
});
