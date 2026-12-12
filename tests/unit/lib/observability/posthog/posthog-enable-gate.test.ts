import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type PosthogGateFacts,
  shouldEnablePosthog,
} from '@/lib/observability/posthog/posthog-enable-gate';

const STAGING_APP: PosthogGateFacts = {
  projectKey: 'phc_test',
  hostname: 'staging.app.rihlaah.com',
  environment: 'staging',
  isWebdriver: false,
};

describe('shouldEnablePosthog', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('enables the signed-in app on staging and production', () => {
    expect(shouldEnablePosthog(STAGING_APP)).toBe(true);
    expect(
      shouldEnablePosthog({ ...STAGING_APP, hostname: 'app.rihlaah.com', environment: 'prod' }),
    ).toBe(true);
  });

  it('stays off without a project key', () => {
    expect(shouldEnablePosthog({ ...STAGING_APP, projectKey: undefined })).toBe(false);
    expect(shouldEnablePosthog({ ...STAGING_APP, projectKey: '' })).toBe(false);
  });

  it('stays off under webdriver, so QA runs do not use the replay quota', () => {
    expect(shouldEnablePosthog({ ...STAGING_APP, isWebdriver: true })).toBe(false);
  });

  it.each(['develop', 'preview', 'development'] as const)('stays off on %s', (environment) => {
    expect(shouldEnablePosthog({ ...STAGING_APP, environment })).toBe(false);
  });

  it.each(['book.rihlaah.com', 'staging.book.rihlaah.com', 'book.localhost'])(
    'stays off on the booking host %s',
    (hostname) => {
      expect(shouldEnablePosthog({ ...STAGING_APP, hostname, environment: 'prod' })).toBe(false);
    },
  );

  it('stays off on a registered custom booking domain', () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.celebrityhajj.nl=celebrityhajj');
    expect(
      shouldEnablePosthog({
        ...STAGING_APP,
        hostname: 'product.celebrityhajj.nl',
        environment: 'prod',
      }),
    ).toBe(false);
  });

  it('stays off on any host that is not an app host, even unregistered', () => {
    expect(
      shouldEnablePosthog({ ...STAGING_APP, hostname: 'reizen.partner.nl', environment: 'prod' }),
    ).toBe(false);
  });
});
