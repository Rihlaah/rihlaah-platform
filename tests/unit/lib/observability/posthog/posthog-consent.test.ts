// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CONSENT_COOKIE, writeAnalyticsConsent } from '@/lib/consent/analytics-consent';
import { applyPosthogConsent } from '@/lib/observability/posthog/posthog-consent';
import { buildPosthogOptions } from '@/lib/observability/posthog/posthog-options';

import type { AnalyticsConsent } from '@/lib/consent/analytics-consent';
import type { BeforeSendFn, CaptureResult, PostHog } from 'posthog-js';

function fakePosthog(status: 'granted' | 'denied' | 'pending') {
  return {
    register: vi.fn(),
    get_explicit_consent_status: vi.fn(() => status),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
  };
}

afterEach(() => {
  document.cookie = `${CONSENT_COOKIE}=; path=/; max-age=0`;
});

describe('applyPosthogConsent', () => {
  it.each([
    ['accepted', 'pending', 'in'],
    ['accepted', 'denied', 'in'],
    ['accepted', 'granted', 'none'],
    ['rejected', 'pending', 'out'],
    ['rejected', 'granted', 'out'],
    ['rejected', 'denied', 'none'],
    [null, 'pending', 'none'],
    [null, 'denied', 'none'],
    // PostHog remembers a yes that our own cookie no longer holds (expired).
    [null, 'granted', 'out'],
  ] as const)('choice %s on a %s instance opts %s', (choice, status, expected) => {
    const posthog = fakePosthog(status);

    applyPosthogConsent(posthog as unknown as PostHog, choice as AnalyticsConsent | null);

    expect(posthog.opt_in_capturing).toHaveBeenCalledTimes(expected === 'in' ? 1 : 0);
    expect(posthog.opt_out_capturing).toHaveBeenCalledTimes(expected === 'out' ? 1 : 0);
  });
});

describe('buildPosthogOptions consent', () => {
  const publicOptions = () => buildPosthogOptions('prod', { surface: 'booking' });

  it('starts the public pages opted out and cookieless until a choice', () => {
    expect(publicOptions().opt_out_capturing_by_default).toBe(true);
    expect(publicOptions().cookieless_mode).toBe('on_reject');
  });

  it('leaves the signed-in app as it was', () => {
    const options = buildPosthogOptions('prod');

    expect(options.opt_out_capturing_by_default).toBeUndefined();
    expect(options.cookieless_mode).toBeUndefined();
  });

  it('applies a stored choice once loaded', () => {
    writeAnalyticsConsent('accepted');
    const posthog = fakePosthog('pending');

    publicOptions().loaded?.(posthog as unknown as PostHog);

    expect(posthog.opt_in_capturing).toHaveBeenCalledWith({ captureEventName: false });
  });

  it('keeps the super properties on events after a consent change clears them', () => {
    const [addSuperProperties] = publicOptions().before_send as BeforeSendFn[];

    const event = addSuperProperties({ properties: {} } as unknown as CaptureResult);

    expect(event?.properties).toEqual({ environment: 'prod', surface: 'booking' });
    expect(addSuperProperties(null as unknown as CaptureResult)).toBeNull();
  });
});
