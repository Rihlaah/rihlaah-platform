// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  applyTagConsent,
  gtagConsentBootstrap,
  metaConsentBootstrap,
} from '@/lib/analytics/tag-consent';
import { CONSENT_COOKIE, writeAnalyticsConsent } from '@/lib/consent/analytics-consent';

type TagWindow = Omit<Window, 'fbq' | 'dataLayer'> & {
  dataLayer?: IArguments[];
  fbq?: ReturnType<typeof vi.fn>;
};

const tagWindow = window as unknown as TagWindow;
const CONSENT_TYPES = ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'];
const all = (value: string) => Object.fromEntries(CONSENT_TYPES.map((type) => [type, value]));

const commands = () => (tagWindow.dataLayer ?? []).map((entry) => Array.from(entry));

function runOnHost(script: string, hostname: string) {
  new Function('location', 'fbq', script)({ hostname }, tagWindow.fbq);
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  tagWindow.dataLayer = undefined;
  tagWindow.fbq = vi.fn();
});

afterEach(() => {
  vi.unstubAllEnvs();
  document.cookie = `${CONSENT_COOKIE}=; path=/; max-age=0`;
});

describe('gtagConsentBootstrap', () => {
  it('denies every Consent Mode type before a choice', () => {
    runOnHost(gtagConsentBootstrap(), 'book.rihlaah.com');

    expect(commands()).toEqual([['consent', 'default', all('denied')]]);
  });

  it('grants at once when the visitor accepted earlier', () => {
    writeAnalyticsConsent('accepted');

    runOnHost(gtagConsentBootstrap(), 'book.rihlaah.com');

    expect(commands()[1]).toEqual(['consent', 'update', all('granted')]);
  });

  it('leaves the app host as it was', () => {
    runOnHost(gtagConsentBootstrap(), 'app.rihlaah.com');

    expect(commands()).toEqual([]);
  });
});

describe('metaConsentBootstrap', () => {
  it('revokes before a choice', () => {
    runOnHost(metaConsentBootstrap(), 'book.rihlaah.com');

    expect(tagWindow.fbq?.mock.calls).toEqual([['consent', 'revoke']]);
  });

  it('grants when the visitor accepted earlier', () => {
    writeAnalyticsConsent('accepted');

    runOnHost(metaConsentBootstrap(), 'book.rihlaah.com');

    expect(tagWindow.fbq?.mock.calls).toEqual([
      ['consent', 'revoke'],
      ['consent', 'grant'],
    ]);
  });

  it('leaves the app host as it was', () => {
    runOnHost(metaConsentBootstrap(), 'staging.app.rihlaah.com');

    expect(tagWindow.fbq).not.toHaveBeenCalled();
  });
});

describe('without a PostHog key', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '');
  });

  it('leaves the GA4 and Meta tags as they are, because nobody is asked', () => {
    expect(gtagConsentBootstrap()).toBe('');
    expect(metaConsentBootstrap()).toBe('');
  });
});

describe('applyTagConsent', () => {
  it('updates gtag and the pixel on accept', () => {
    runOnHost(gtagConsentBootstrap(), 'book.rihlaah.com');
    tagWindow.dataLayer = [];

    applyTagConsent('accepted');

    expect(commands()).toEqual([['consent', 'update', all('granted')]]);
    expect(tagWindow.fbq).toHaveBeenCalledWith('consent', 'grant');
  });

  it('withdraws and removes the GA and Meta cookies on reject', () => {
    document.cookie = '_ga=GA1.1; path=/';
    document.cookie = '_ga_ABC=GS1; path=/';
    document.cookie = '_fbp=fb.1; path=/';
    document.cookie = 'keep=1; path=/';

    runOnHost(gtagConsentBootstrap(), 'book.rihlaah.com');
    tagWindow.dataLayer = [];

    applyTagConsent('rejected');

    expect(commands()).toEqual([['consent', 'update', all('denied')]]);
    expect(tagWindow.fbq).toHaveBeenCalledWith('consent', 'revoke');
    expect(document.cookie).toBe('keep=1');
  });
});
