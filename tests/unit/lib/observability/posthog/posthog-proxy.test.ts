import { describe, expect, it } from 'vitest';

import {
  isPosthogProxyPath,
  posthogProxyRequestHeaders,
  posthogProxyRewrites,
  withoutTrailingSlash,
} from '@/lib/observability/posthog/posthog-proxy';

describe('posthogProxyRewrites', () => {
  it('sends assets to the EU assets host and the API to the EU host', () => {
    expect(posthogProxyRewrites('phc_test')).toEqual([
      {
        source: '/ingest/static/:path*',
        destination: 'https://eu-assets.i.posthog.com/static/:path*',
      },
      {
        source: '/ingest/array/:path*',
        destination: 'https://eu-assets.i.posthog.com/array/:path*',
      },
      { source: '/ingest/:path*', destination: 'https://eu.i.posthog.com/:path*/' },
    ]);
  });

  it.each([undefined, ''])('has no route to PostHog without a project key (%s)', (projectKey) => {
    expect(posthogProxyRewrites(projectKey)).toEqual([]);
  });
});

describe('withoutTrailingSlash', () => {
  it('drops the slash Next.js would redirect away', () => {
    expect(withoutTrailingSlash(new URL('https://app.rihlaah.com/ingest/e/?ip=0')).href).toBe(
      'https://app.rihlaah.com/ingest/e?ip=0',
    );
  });

  it('leaves asset paths alone', () => {
    const url = 'https://app.rihlaah.com/ingest/static/recorder.js?v=1';
    expect(withoutTrailingSlash(new URL(url)).href).toBe(url);
  });
});

describe('isPosthogProxyPath', () => {
  it('matches /ingest and below only', () => {
    expect(isPosthogProxyPath('/ingest')).toBe(true);
    expect(isPosthogProxyPath('/ingest/e')).toBe(true);
    expect(isPosthogProxyPath('/ingestion')).toBe(false);
    expect(isPosthogProxyPath('/dashboard')).toBe(false);
  });
});

describe('posthogProxyRequestHeaders', () => {
  it('drops the cookies and keeps the rest', () => {
    const headers = posthogProxyRequestHeaders(
      new Headers({ cookie: 'sb-x-auth-token=secret', 'content-type': 'text/plain' }),
    );
    expect(headers.has('cookie')).toBe(false);
    expect(headers.get('content-type')).toBe('text/plain');
  });
});
