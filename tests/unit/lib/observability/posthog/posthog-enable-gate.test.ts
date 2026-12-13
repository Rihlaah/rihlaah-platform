import { describe, expect, it } from 'vitest';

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

  it.each(['book.rihlaah.com', 'staging.book.rihlaah.com', 'product.celebrityhajj.nl'])(
    'records the public host %s on a prod or staging build',
    (hostname) => {
      expect(shouldEnablePosthog({ ...STAGING_APP, hostname, environment: 'prod' })).toBe(true);
      expect(shouldEnablePosthog({ ...STAGING_APP, hostname, environment: 'staging' })).toBe(true);
    },
  );

  it.each(['test.book.rihlaah.com', 'book.localhost', 'localhost'])(
    'stays off on %s, which is not a prod or staging build',
    (hostname) => {
      expect(shouldEnablePosthog({ ...STAGING_APP, hostname, environment: 'develop' })).toBe(false);
      expect(shouldEnablePosthog({ ...STAGING_APP, hostname, environment: 'development' })).toBe(
        false,
      );
    },
  );
});
