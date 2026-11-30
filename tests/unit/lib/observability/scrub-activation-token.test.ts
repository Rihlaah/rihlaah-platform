import { describe, expect, it } from 'vitest';

import {
  scrubActivationToken,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
} from '@/lib/observability/scrub-activation-token';

import type { ErrorEvent } from '@sentry/nextjs';

const RAW = 'AbC_dEf-123';

describe('scrubActivationToken', () => {
  it('masks the token query parameter and keeps the rest', () => {
    expect(scrubActivationToken(`https://app.rihlaah.com/activeren?token=${RAW}&x=1`)).toBe(
      'https://app.rihlaah.com/activeren?token=[redacted]&x=1',
    );
  });

  it('leaves URLs without a token alone', () => {
    expect(scrubActivationToken('/login?next=/dashboard')).toBe('/login?next=/dashboard');
  });
});

describe('Sentry hooks', () => {
  it('scrubs the request URL, query string and referer of an event', () => {
    const event = scrubSentryEvent({
      type: undefined,
      request: {
        url: `https://app.rihlaah.com/activeren?token=${RAW}`,
        query_string: `token=${RAW}`,
        headers: { referer: `https://app.rihlaah.com/activeren?token=${RAW}` },
      },
    } as ErrorEvent);

    expect(JSON.stringify(event)).not.toContain(RAW);
  });

  it('scrubs navigation breadcrumbs', () => {
    const breadcrumb = scrubSentryBreadcrumb({
      category: 'navigation',
      data: { from: `/activeren?token=${RAW}`, to: '/login' },
    });

    expect(JSON.stringify(breadcrumb)).not.toContain(RAW);
  });
});
