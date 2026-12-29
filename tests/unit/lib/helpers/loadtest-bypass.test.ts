import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';

const BYPASS_KEY = 'super-secret-loadtest-key';
const DEVELOP_URL = 'https://xrbciziqiuxjadendhdg.supabase.co';
const STAGING_URL = 'https://wuvoglhagtozifrocfwy.supabase.co';
const PRODUCTION_URL = 'https://wtukjbzgkimqfrotrneg.supabase.co';

function headersWith(key: string | undefined): Headers {
  const headers = new Headers();
  if (key !== undefined) {
    headers.set('x-loadtest-key', key);
  }
  return headers;
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', DEVELOP_URL);
});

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

  it.each([
    ['develop', DEVELOP_URL],
    ['staging', STAGING_URL],
    ['a local stack', 'http://localhost:54321'],
  ])('returns true on %s with the right key', (_label, url) => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', BYPASS_KEY);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', url);

    expect(hasLoadTestBypass(headersWith(BYPASS_KEY))).toBe(true);
  });

  // `hotfix/*` previews: VERCEL_ENV is 'preview', the database is production's.
  it.each([
    ['the production database', PRODUCTION_URL],
    ['an unknown database', 'https://other.supabase.co'],
    ['an unparsable address', 'not a url'],
    ['no address', undefined],
  ])('returns false on a preview with %s, even with the right key', (_label, url) => {
    vi.stubEnv('LOADTEST_BYPASS_KEY', BYPASS_KEY);
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', url);

    expect(hasLoadTestBypass(headersWith(BYPASS_KEY))).toBe(false);
  });
});
