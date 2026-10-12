import { afterEach, describe, expect, it, vi } from 'vitest';

import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';

const BYPASS_KEY = 'super-secret-loadtest-key';

function headersWith(key: string | undefined): Headers {
  const headers = new Headers();
  if (key !== undefined) {
    headers.set('x-loadtest-key', key);
  }
  return headers;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('hasLoadTestBypass', () => {
  it('returns false when LOADTEST_BYPASS_KEY is unset, even with a matching header', () => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', '');

    expect(hasLoadTestBypass(headersWith(BYPASS_KEY))).toBe(false);
  });

  it('returns true when the key is set, the header matches, and VERCEL_ENV is preview', () => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', BYPASS_KEY);
    vi.stubEnv('VERCEL_ENV', 'preview');

    expect(hasLoadTestBypass(headersWith(BYPASS_KEY))).toBe(true);
  });

  it('returns true when the key is set, the header matches, and VERCEL_ENV is unset', () => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', BYPASS_KEY);
    vi.stubEnv('VERCEL_ENV', '');

    expect(hasLoadTestBypass(headersWith(BYPASS_KEY))).toBe(true);
  });

  it('returns false when the key is set, the header matches, but VERCEL_ENV is production', () => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', BYPASS_KEY);
    vi.stubEnv('VERCEL_ENV', 'production');

    expect(hasLoadTestBypass(headersWith(BYPASS_KEY))).toBe(false);
  });

  it('returns false when the header value does not match the bypass key', () => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', BYPASS_KEY);
    vi.stubEnv('VERCEL_ENV', 'preview');

    expect(hasLoadTestBypass(headersWith('wrong-key-wrong-key'))).toBe(false);
  });

  it('returns false when the header is missing', () => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', BYPASS_KEY);
    vi.stubEnv('VERCEL_ENV', 'preview');

    expect(hasLoadTestBypass(headersWith(undefined))).toBe(false);
  });

  it('returns false when the header value has a different length than the bypass key', () => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', BYPASS_KEY);
    vi.stubEnv('VERCEL_ENV', 'preview');

    expect(hasLoadTestBypass(headersWith('short'))).toBe(false);
  });
});
