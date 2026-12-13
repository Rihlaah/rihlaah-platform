import { describe, expect, it } from 'vitest';

import { mergeSeasonContent } from '@/lib/services/hajj/resolve-season-content';

const DEFAULT_TRUST_POINT_COUNT = 4;

describe('mergeSeasonContent trust points', () => {
  it('has four default points, each with a gold sub-title', () => {
    const { trust } = mergeSeasonContent(null);
    expect(trust.items).toHaveLength(DEFAULT_TRUST_POINT_COUNT);
    expect(trust.items.every((item) => item.subtitle)).toBe(true);
  });

  it('keeps a stored point without sub-title and gives it none', () => {
    const { trust } = mergeSeasonContent({ trust: { items: [{ title: 'A', text: 'B' }] } });
    expect(trust.items).toEqual([{ title: 'A', subtitle: null, text: 'B' }]);
  });

  it('falls back to the default second paragraph of the hero', () => {
    expect(mergeSeasonContent({ hero_body: 'Eigen tekst' }).heroBody).toBe('Eigen tekst');
    expect(mergeSeasonContent(null).heroBody.length).toBeGreaterThan(0);
  });
});
