import { describe, expect, it } from 'vitest';

import { parseHashRecoveryTokens } from '@/lib/auth/reset-password';

describe('parseHashRecoveryTokens', () => {
  it('extracts both tokens from a recovery hash fragment', () => {
    expect(parseHashRecoveryTokens('#access_token=abc&refresh_token=def&type=recovery')).toEqual({
      accessToken: 'abc',
      refreshToken: 'def',
    });
  });

  it('accepts a fragment without a leading hash character', () => {
    expect(parseHashRecoveryTokens('access_token=abc&refresh_token=def')).toEqual({
      accessToken: 'abc',
      refreshToken: 'def',
    });
  });

  it('returns null when the refresh token is missing', () => {
    expect(parseHashRecoveryTokens('#access_token=abc&type=recovery')).toBeNull();
  });

  it('returns null for an empty fragment', () => {
    expect(parseHashRecoveryTokens('')).toBeNull();
  });
});
