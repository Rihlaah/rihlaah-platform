import { describe, expect, it } from 'vitest';

import { buildCanonicalBookingUrl, shortenMetaDescription } from '@/lib/utils/booking-page-meta';

// Card #757: the public trip page names its own description and canonical URL.

describe('shortenMetaDescription', () => {
  it('collapses whitespace and strips tags', () => {
    expect(shortenMetaDescription('<p>Een  reis\n naar <b>Madinah</b></p>')).toBe(
      'Een reis naar Madinah',
    );
  });

  it('cuts a long text at a word boundary with an ellipsis', () => {
    const text = 'woord '.repeat(60);
    const result = shortenMetaDescription(text);
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result.endsWith('…')).toBe(true);
    expect(result).not.toContain('woord…woord');
  });

  it('gives an empty text for a missing description', () => {
    expect(shortenMetaDescription(null)).toBe('');
    expect(shortenMetaDescription('   ')).toBe('');
  });
});

describe('buildCanonicalBookingUrl', () => {
  it('points at the trip page on the host of the request', () => {
    expect(
      buildCanonicalBookingUrl({ host: 'test.app.rihlaah.com', orgSlug: 'org', tripSlug: 'trip' }),
    ).toBe('https://test.app.rihlaah.com/book/org/trip');
  });

  it('uses http for localhost and gives null without a host', () => {
    expect(buildCanonicalBookingUrl({ host: 'localhost:3000', orgSlug: 'o', tripSlug: 't' })).toBe(
      'http://localhost:3000/book/o/t',
    );
    expect(buildCanonicalBookingUrl({ host: null, orgSlug: 'o', tripSlug: 't' })).toBeNull();
  });
});
