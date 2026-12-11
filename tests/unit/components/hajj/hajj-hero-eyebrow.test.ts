import { describe, expect, it } from 'vitest';

import { buildEyebrow } from '@/components/hajj/landing/HajjHero';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Card #683 finding 2026-12-11: the hero shows no dates, because every package of the season
// has its own start and end date.
function viewOf(label: string, hijriYear: number): PublicHajjSeasonView {
  return {
    season: {
      label,
      hijriYear,
      expectedStartDate: '2028-04-10',
      expectedEndDate: '2028-05-10',
    },
  } as unknown as PublicHajjSeasonView;
}

describe('buildEyebrow', () => {
  it('shows the season and the Hijri year only', () => {
    expect(buildEyebrow(viewOf('Hadj april 2028', 1449))).toBe('HADJ APRIL 2028 · 1449 AH');
  });

  it('never shows the season dates', () => {
    const eyebrow = buildEyebrow(viewOf('Hadj april 2028', 1449));

    expect(eyebrow).not.toMatch(/10 april|10 mei|–/);
  });
});
