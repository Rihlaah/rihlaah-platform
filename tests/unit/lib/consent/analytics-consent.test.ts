// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CONSENT_COOKIE,
  isConsentRequiredHost,
  readAnalyticsConsent,
  subscribeToAnalyticsConsent,
  writeAnalyticsConsent,
} from '@/lib/consent/analytics-consent';

describe('analytics consent', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    document.cookie = `${CONSENT_COOKIE}=; path=/; max-age=0`;
  });

  it('is undecided without the cookie', () => {
    expect(readAnalyticsConsent()).toBeNull();
  });

  it.each(['accepted', 'rejected'] as const)('stores the choice %s in a cookie', (choice) => {
    writeAnalyticsConsent(choice);

    expect(readAnalyticsConsent()).toBe(choice);
    expect(document.cookie).toContain(`${CONSENT_COOKIE}=${choice}`);
  });

  it('ignores a cookie with another value', () => {
    document.cookie = `${CONSENT_COOKIE}=maybe; path=/`;

    expect(readAnalyticsConsent()).toBeNull();
  });

  it('tells subscribers about a change until they unsubscribe', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToAnalyticsConsent(listener);

    writeAnalyticsConsent('accepted');
    unsubscribe();
    writeAnalyticsConsent('rejected');

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['book.rihlaah.com', true],
    ['product.demotravel.nl', true],
    ['localhost', true],
    ['app.rihlaah.com', false],
    ['staging.app.rihlaah.com', false],
    ['Test.App.Rihlaah.com', false],
  ])('asks for consent on %s: %s', (hostname, required) => {
    expect(isConsentRequiredHost(hostname)).toBe(required);
  });

  it.each([undefined, ''])('asks nowhere without a PostHog key (%s)', (projectKey) => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', projectKey);

    expect(isConsentRequiredHost('book.rihlaah.com')).toBe(false);
  });
});
