import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';

// Card #703: the Dutch text of a catalog key without a request or React.

describe('dutchText', () => {
  it('reads a key of the nl catalog', () => {
    expect(dutchText('auth')('flowErrors.reauthFailed')).toBe('Het wachtwoord is onjuist.');
  });

  it('accepts a nested namespace', () => {
    expect(dutchText('auth.login')('submit')).toBe('Inloggen');
  });
});
