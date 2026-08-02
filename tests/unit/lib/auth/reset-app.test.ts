import { describe, expect, it } from 'vitest';

import { buildAppResetUrl, parseRecoveryErrorCode, resolveAppScheme } from '@/lib/auth/reset-app';

describe('resolveAppScheme', () => {
  it.each(['com.rihlaah.app', 'com.rihlaah.app.dev', 'com.rihlaah.app.staging'])(
    'accepts the known flavor scheme %s',
    (scheme) => {
      expect(resolveAppScheme(scheme)).toBe(scheme);
    },
  );

  it('falls back to the prod scheme for an unknown scheme', () => {
    expect(resolveAppScheme('com.evil.hijack')).toBe('com.rihlaah.app');
  });

  it('falls back to the prod scheme when the query param is absent', () => {
    expect(resolveAppScheme(null)).toBe('com.rihlaah.app');
  });
});

describe('parseRecoveryErrorCode', () => {
  it('extracts the error_code from a GoTrue error fragment', () => {
    expect(
      parseRecoveryErrorCode('#error=access_denied&error_code=otp_expired&error_description=x'),
    ).toBe('otp_expired');
  });

  it('falls back to the error param when error_code is missing', () => {
    expect(parseRecoveryErrorCode('#error=access_denied')).toBe('access_denied');
  });

  it('returns null for a token fragment without an error', () => {
    expect(parseRecoveryErrorCode('#access_token=abc&refresh_token=def&type=recovery')).toBeNull();
  });

  it('returns null for an empty fragment', () => {
    expect(parseRecoveryErrorCode('')).toBeNull();
  });
});

describe('buildAppResetUrl', () => {
  it('forwards the token fragment to the app reset-callback deep link', () => {
    expect(buildAppResetUrl('com.rihlaah.app.staging', '#access_token=abc&refresh_token=def')).toBe(
      'com.rihlaah.app.staging://reset-callback/#access_token=abc&refresh_token=def',
    );
  });

  it('adds the hash separator when the fragment has none', () => {
    expect(buildAppResetUrl('com.rihlaah.app', 'access_token=abc')).toBe(
      'com.rihlaah.app://reset-callback/#access_token=abc',
    );
  });
});
