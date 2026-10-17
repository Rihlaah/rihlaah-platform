import { describe, expect, it } from 'vitest';

import { buildExtraSelectionKey } from '@/lib/utils/booking-extra-key';

import { findExtraByKey } from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

describe('buildExtraSelectionKey', () => {
  it('prefers code, then id, then name', () => {
    expect(buildExtraSelectionKey({ code: 'ZIY', id: 'x1', name: 'Ziyarah' }, 0)).toBe(
      'extra-0-ZIY',
    );
    expect(buildExtraSelectionKey({ id: 'x1', name: 'Ziyarah' }, 2)).toBe('extra-2-x1');
    expect(buildExtraSelectionKey({ name: 'Ziyarah' }, 1)).toBe('extra-1-Ziyarah');
    expect(buildExtraSelectionKey({}, 0)).toBe('extra-0-unnamed');
  });

  it('round-trips through the booking engine lookup', () => {
    const extras = [
      { id: 'a', name: 'Babybed' },
      { id: 'b', name: 'Verzekering' },
    ];
    expect(findExtraByKey(buildExtraSelectionKey(extras[1], 1), extras)).toBe(extras[1]);
  });
});
