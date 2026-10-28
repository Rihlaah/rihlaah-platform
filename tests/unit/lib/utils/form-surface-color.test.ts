import { describe, expect, it } from 'vitest';

import { relativeLuminanceOfHex, resolveFormSurfaceColor } from '@/lib/utils/form-surface-color';

const FALLBACK = '#F3F1EC';

describe('resolveFormSurfaceColor', () => {
  it('keeps a light header colour', () => {
    expect(resolveFormSurfaceColor('#F9F4E8', FALLBACK)).toBe('#F9F4E8');
  });

  it.each(['#000000', '#1a1a1a', '#333', '#0a3d62'])('replaces the dark colour %s', (dark) => {
    expect(resolveFormSurfaceColor(dark, FALLBACK)).toBe(FALLBACK);
  });

  it('falls back when there is no colour', () => {
    expect(resolveFormSurfaceColor(null, FALLBACK)).toBe(FALLBACK);
    expect(resolveFormSurfaceColor('', FALLBACK)).toBe(FALLBACK);
  });

  it('falls back for a colour it cannot parse', () => {
    expect(resolveFormSurfaceColor('rebeccapurple', FALLBACK)).toBe(FALLBACK);
  });
});

describe('relativeLuminanceOfHex', () => {
  it('is 1 for white and 0 for black, expanding short hex', () => {
    expect(relativeLuminanceOfHex('#fff')).toBeCloseTo(1);
    expect(relativeLuminanceOfHex('#000000')).toBe(0);
  });
});
