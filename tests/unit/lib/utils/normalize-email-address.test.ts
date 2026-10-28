import { describe, expect, it } from 'vitest';

import { normalizeEmailAddress } from '@/lib/utils/normalize-email-address';

describe('normalizeEmailAddress', () => {
  it('lower-cases the address', () => {
    expect(normalizeEmailAddress('Delivered+Case@Resend.dev')).toBe('delivered+case@resend.dev');
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeEmailAddress('  a@b.nl \n')).toBe('a@b.nl');
  });

  it('keeps an empty address empty', () => {
    expect(normalizeEmailAddress('')).toBe('');
  });
});
