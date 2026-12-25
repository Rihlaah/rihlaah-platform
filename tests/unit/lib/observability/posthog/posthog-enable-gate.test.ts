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

  // Card #768: the page behind the personal Hajj link loads no analytics at all.
  const PUBLIC_PROD: PosthogGateFacts = {
    ...STAGING_APP,
    hostname: 'book.rihlaah.com',
    environment: 'prod',
  };

  it.each([
    '/hadj/acme/hadj-2027/pakket',
    '/hadj/acme/hadj-2027/pakket/',
    '/hadj/hadj-2027/pakket',
    '/hadj/hadj-2027/pakket/',
  ])('stays off on the personal package page %s', (pathname) => {
    expect(shouldEnablePosthog({ ...PUBLIC_PROD, pathname })).toBe(false);
  });

  it.each([
    '/booking/complete-profile',
    '/booking/complete-profile/',
    '/pelgrim/update-passport',
    '/pelgrim/update-passport/',
  ])('stays off on the page behind a mailed link %s', (pathname) => {
    expect(shouldEnablePosthog({ ...PUBLIC_PROD, pathname })).toBe(false);
  });

  it.each([
    '/',
    '/hadj/acme/hadj-2027',
    '/hadj/hadj-2027',
    '/hadj/pakket',
    '/hadj/acme/hadj-2027/pakketten',
    '/book/acme/umrah-mei',
    '/booking/success',
    '/booking/complete-profile-help',
    '/dashboard/organisator/boekingen',
    '/dashboard/organisator/hadj/seizoenen/1/pakketten',
  ])('keeps running on %s', (pathname) => {
    expect(shouldEnablePosthog({ ...PUBLIC_PROD, pathname })).toBe(true);
  });

  // Card #819: the account pages get a password or a token from a mail.
  it.each([
    '/forgot-password',
    '/reset-password',
    '/activeren',
    '/e-mail-bevestigen',
    '/e-mail-herstellen',
    '/reset-app',
  ])('stays off on the account page %s', (pathname) => {
    expect(shouldEnablePosthog({ ...PUBLIC_PROD, pathname })).toBe(false);
    expect(shouldEnablePosthog({ ...PUBLIC_PROD, pathname: `${pathname}/` })).toBe(false);
  });

  it('keeps running on a page whose name only starts like one', () => {
    expect(shouldEnablePosthog({ ...PUBLIC_PROD, pathname: '/reset-password-help' })).toBe(true);
  });
});
