import { afterEach, describe, expect, it, vi } from 'vitest';

import { isDevEnv, isDevOrStagingEnv } from '@/lib/helpers/env';

describe('isDevOrStagingEnv', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns true in development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.com');
    expect(isDevOrStagingEnv()).toBe(true);
  });

  it('returns true for staging URLs in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.app.rihlaah.com');
    expect(isDevOrStagingEnv()).toBe(true);
  });

  it('returns true for test URLs in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://test.app.rihlaah.com');
    expect(isDevOrStagingEnv()).toBe(true);
  });

  it('returns false for production URL', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.com');
    expect(isDevOrStagingEnv()).toBe(false);
  });

  it('returns false in production with missing site URL', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    expect(isDevOrStagingEnv()).toBe(false);
  });
});

describe('isDevEnv', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns true in development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.com');
    expect(isDevEnv()).toBe(true);
  });

  it('returns false for staging URLs in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.app.rihlaah.com');
    expect(isDevEnv()).toBe(false);
  });

  it('returns true for test URLs in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://test.app.rihlaah.com');
    expect(isDevEnv()).toBe(true);
  });

  it('returns false for production URL', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.com');
    expect(isDevEnv()).toBe(false);
  });

  it('returns false in production with missing site URL', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    expect(isDevEnv()).toBe(false);
  });
});
