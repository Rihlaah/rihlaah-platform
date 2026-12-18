import { describe, expect, it } from 'vitest';

import { buildCanonicalBookingUrl, shortenMetaDescription } from '@/lib/utils/booking-page-meta';

// Card #757: the public trip page names its own description and canonical URL.

const REPEATED_WORDS = 60;
const MAX_LENGTH = 160;

describe('shortenMetaDescription', () => {
  it('collapses whitespace and strips tags', () => {
    expect(shortenMetaDescription('<p>Een  reis\n naar <b>Madinah</b></p>')).toBe(
      'Een reis naar Madinah',
    );
  });

  it('cuts a long text at a word boundary with an ellipsis', () => {
    const text = 'woord '.repeat(REPEATED_WORDS);
    const result = shortenMetaDescription(text);
    expect(result.length).toBeLessThanOrEqual(MAX_LENGTH);
    expect(result.endsWith('…')).toBe(true);
    expect(result).not.toContain('woord…woord');
  });

  it('gives an empty text for a missing description', () => {
    expect(shortenMetaDescription(null)).toBe('');
    expect(shortenMetaDescription('   ')).toBe('');
  });
});

describe('buildCanonicalBookingUrl', () => {
  it('maps the app host to the booking host and the /<org>/<trip> path', () => {
    expect(
      buildCanonicalBookingUrl({
        appOrigin: 'https://test.app.rihlaah.com',
        orgSlug: 'org',
        tripSlug: 'trip',
      }),
    ).toBe('https://test.book.rihlaah.com/org/trip');
  });

  it('keeps localhost on http under /book', () => {
    expect(
      buildCanonicalBookingUrl({ appOrigin: 'http://localhost:3000', orgSlug: 'o', tripSlug: 't' }),
    ).toBe('http://localhost:3000/book/o/t');
  });

  it('gives null without a configured origin or with an unusable one', () => {
    expect(
      buildCanonicalBookingUrl({ appOrigin: undefined, orgSlug: 'o', tripSlug: 't' }),
    ).toBeNull();
    expect(buildCanonicalBookingUrl({ appOrigin: 'nope', orgSlug: 'o', tripSlug: 't' })).toBeNull();
  });
});
