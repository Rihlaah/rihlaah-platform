import { describe, expect, it } from 'vitest';

import {
  organizationSlugFromUrl,
  posthogSurface,
  recordsAnonymously,
} from '@/lib/observability/posthog/posthog-surface';

describe('posthogSurface', () => {
  it.each([
    ['app.rihlaah.com', '/dashboard', 'app'],
    ['staging.app.rihlaah.com', '/hadj/x', 'app'],
    ['book.rihlaah.com', '/umrah/trip', 'booking'],
    ['product.celebrityhajj.nl', '/booking/success', 'booking'],
    ['book.rihlaah.com', '/hadj/celebrityhajj/2027', 'hajj'],
    ['product.celebrityhajj.nl', '/hadj/2027', 'hajj'],
  ] as const)('%s %s is %s', (hostname, pathname, expected) => {
    expect(posthogSurface(hostname, pathname)).toBe(expected);
  });

  it('records anonymously on the public pages only', () => {
    expect(recordsAnonymously('app')).toBe(false);
    expect(recordsAnonymously('booking')).toBe(true);
    expect(recordsAnonymously('hajj')).toBe(true);
  });
});

describe('organizationSlugFromUrl', () => {
  it('reads the slug of a Hajj page on a shared booking host', () => {
    expect(organizationSlugFromUrl('book.rihlaah.com', '/hadj/celebrityhajj/2027')).toBe(
      'celebrityhajj',
    );
  });

  it('knows nothing on a custom domain or another path', () => {
    expect(
      organizationSlugFromUrl('product.celebrityhajj.nl', '/hadj/celebrityhajj/2027'),
    ).toBeNull();
    expect(organizationSlugFromUrl('book.rihlaah.com', '/umrah/trip')).toBeNull();
  });
});
