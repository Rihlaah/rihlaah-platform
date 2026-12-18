import { describe, expect, it } from 'vitest';

import { toSiteExtras } from '@/lib/services/sites/site-trip-offer-mappers';

// Card #757: the site lists the extras in the organiser's order (the dashboard's "Order" column).

const FIRST = 1;
const SECOND = 2;
const THIRD = 3;
const FOURTH = 4;

const extra = (name: string, order?: unknown) => ({ code: name, name, order });

describe('toSiteExtras order', () => {
  it('sorts by the numeric order, ascending', () => {
    const result = toSiteExtras([
      extra('Diner', FIRST),
      extra('Bagage', FOURTH),
      extra('Paspoort', THIRD),
      extra('Babybed', SECOND),
    ]);
    expect(result.map((item) => item.code)).toEqual(['Diner', 'Babybed', 'Paspoort', 'Bagage']);
  });

  it('keeps equal orders in array position and puts unnumbered extras last in array order', () => {
    const result = toSiteExtras([
      extra('Z-none'),
      extra('B', 2),
      extra('A', 2),
      extra('Y-bad', 'x'),
      extra('First', 1),
    ]);
    expect(result.map((item) => item.code)).toEqual(['First', 'B', 'A', 'Z-none', 'Y-bad']);
  });

  it('accepts a numeric text and does not add order to the response', () => {
    const [first, second] = toSiteExtras([extra('Two', '2'), extra('One', '1')]);
    expect(first.code).toBe('One');
    expect(second.code).toBe('Two');
    expect(first).not.toHaveProperty('order');
  });
});
