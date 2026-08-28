import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildAppLoginDeepLink, resolveCurrentAppScheme } from '@/lib/auth/app-deep-link';

describe('resolveCurrentAppScheme', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('resolves the dev scheme in local development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.com');
    expect(resolveCurrentAppScheme()).toBe('com.rihlaah.app.dev');
  });

  it('resolves the dev scheme for a deployed test URL', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://test.app.rihlaah.com');
    expect(resolveCurrentAppScheme()).toBe('com.rihlaah.app.dev');
  });

  it('resolves the staging scheme for a staging URL', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.app.rihlaah.com');
    expect(resolveCurrentAppScheme()).toBe('com.rihlaah.app.staging');
  });

  it('resolves the prod scheme for the production URL', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.com');
    expect(resolveCurrentAppScheme()).toBe('com.rihlaah.app');
  });
});

describe('buildAppLoginDeepLink', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('builds the reset-callback deep link using the resolved scheme', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.app.rihlaah.com');
    expect(buildAppLoginDeepLink()).toBe('com.rihlaah.app.staging://reset-callback/');
  });
});
