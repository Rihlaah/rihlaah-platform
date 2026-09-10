import { describe, expect, it } from 'vitest';

import { buildBookingPageTitle } from '@/lib/utils/booking-page-title';

describe('buildBookingPageTitle', () => {
  it('joins the trip name and the company name with a dash', () => {
    expect(
      buildBookingPageTitle(
        'Umrah September 2026 (11 Days): 24 September to 4 October',
        'Demo Travel',
      ),
    ).toBe('Umrah September 2026 (11 Days): 24 September to 4 October - Demo Travel');
  });

  it('returns null when neither half is known, so the root layout title stands', () => {
    expect(buildBookingPageTitle(null, null)).toBeNull();
    expect(buildBookingPageTitle(undefined, undefined)).toBeNull();
  });

  it('drops the missing half instead of emitting a dangling separator', () => {
    expect(buildBookingPageTitle('Umrah November 2037', null)).toBe('Umrah November 2037');
    expect(buildBookingPageTitle(null, 'Demo Travel')).toBe('Demo Travel');
  });

  it('treats a blank or whitespace-only value as missing', () => {
    expect(buildBookingPageTitle('   ', 'Demo Travel')).toBe('Demo Travel');
    expect(buildBookingPageTitle('', '')).toBeNull();
  });

  it('trims surrounding whitespace on both halves', () => {
    expect(buildBookingPageTitle('  Umrah November 2037  ', '  Demo Travel  ')).toBe(
      'Umrah November 2037 - Demo Travel',
    );
  });
});
