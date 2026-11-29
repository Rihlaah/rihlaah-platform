import { describe, expect, it } from 'vitest';

import {
  buildActivationAppLink,
  buildAppLoginLink,
  isMobileUserAgent,
} from '@/lib/activation/activation-app-link';

const TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';

describe('buildActivationAppLink', () => {
  it.each([
    ['app.rihlaah.com', 'com.rihlaah.app'],
    ['staging.app.rihlaah.com', 'com.rihlaah.app.staging'],
    ['test.app.rihlaah.com', 'com.rihlaah.app.dev'],
    ['localhost:3000', 'com.rihlaah.app.dev'],
    ['my-preview.vercel.app', 'com.rihlaah.app.dev'],
  ])('uses the right scheme for host %s', (host, scheme) => {
    expect(buildActivationAppLink(host, TOKEN)).toBe(`${scheme}://activate?token=${TOKEN}`);
  });

  it('URL-encodes the token', () => {
    expect(buildActivationAppLink('app.rihlaah.com', 'a&b=c')).toBe(
      'com.rihlaah.app://activate?token=a%26b%3Dc',
    );
  });
});

describe('isMobileUserAgent', () => {
  it.each([
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
    'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile',
  ])('detects a mobile device: %s', (userAgent) => {
    expect(isMobileUserAgent(userAgent)).toBe(true);
  });

  it.each([
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/120.0',
    '',
  ])('rejects a desktop browser: %s', (userAgent) => {
    expect(isMobileUserAgent(userAgent)).toBe(false);
  });
});

describe('buildAppLoginLink', () => {
  it.each([
    ['app.rihlaah.com', 'com.rihlaah.app'],
    ['staging.app.rihlaah.com', 'com.rihlaah.app.staging'],
    ['localhost:3000', 'com.rihlaah.app.dev'],
  ])('opens the login screen for host %s', (host, scheme) => {
    expect(buildAppLoginLink(host)).toBe(`${scheme}://login`);
  });
});
