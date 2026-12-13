import { describe, expect, it } from 'vitest';

import { isChaosEnabled } from '@/lib/chaos/chaos-config';

const DEVELOP_URL = 'https://xrbciziqiuxjadendhdg.supabase.co';
const STAGING_URL = 'https://wuvoglhagtozifrocfwy.supabase.co';
const PRODUCTION_URL = 'https://wtukjbzgkimqfrotrneg.supabase.co';

function env(
  overrides: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return {
    CHAOS_FAULTS_ENABLED: 'true',
    VERCEL_ENV: 'preview',
    NEXT_PUBLIC_SUPABASE_URL: DEVELOP_URL,
    ...overrides,
  };
}

describe('isChaosEnabled', () => {
  it('is on for the develop and staging projects when the flag is true', () => {
    expect(isChaosEnabled(env())).toBe(true);
    expect(isChaosEnabled(env({ NEXT_PUBLIC_SUPABASE_URL: STAGING_URL }))).toBe(true);
  });

  it('is on for the local stack hosts', () => {
    for (const url of ['http://127.0.0.1:54321', 'http://localhost:54321', 'http://kong:8000']) {
      expect(isChaosEnabled(env({ NEXT_PUBLIC_SUPABASE_URL: url }))).toBe(true);
    }
  });

  it('is off unless the flag is exactly "true"', () => {
    expect(isChaosEnabled(env({ CHAOS_FAULTS_ENABLED: undefined }))).toBe(false);
    expect(isChaosEnabled(env({ CHAOS_FAULTS_ENABLED: 'TRUE' }))).toBe(false);
    expect(isChaosEnabled(env({ CHAOS_FAULTS_ENABLED: '1' }))).toBe(false);
  });

  it('is off on a production deployment', () => {
    expect(isChaosEnabled(env({ VERCEL_ENV: 'production' }))).toBe(false);
  });

  it('is off for the production project host', () => {
    expect(isChaosEnabled(env({ NEXT_PUBLIC_SUPABASE_URL: PRODUCTION_URL }))).toBe(false);
  });

  it('is off for a host that merely contains the production ref', () => {
    const url = 'https://localhost.wtukjbzgkimqfrotrneg.example.com';
    expect(isChaosEnabled(env({ NEXT_PUBLIC_SUPABASE_URL: url }))).toBe(false);
  });

  it('is off for an unknown host, a missing URL or an invalid URL', () => {
    expect(isChaosEnabled(env({ NEXT_PUBLIC_SUPABASE_URL: 'https://other.supabase.co' }))).toBe(
      false,
    );
    expect(isChaosEnabled(env({ NEXT_PUBLIC_SUPABASE_URL: undefined }))).toBe(false);
    expect(isChaosEnabled(env({ NEXT_PUBLIC_SUPABASE_URL: 'not a url' }))).toBe(false);
  });
});
