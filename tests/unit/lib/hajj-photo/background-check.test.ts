/* eslint-disable no-magic-numbers -- pixel values are the fixtures */
import { describe, expect, it } from 'vitest';

import { checkPasfotoBackground } from '@/lib/hajj-photo/background-check';

import type { PixelData } from '@/lib/hajj-photo/background-check';

const WIDTH = 48;
const HEIGHT = 64;

/** A synthetic photo: a background painter for the border and a dark "face" block in the middle. */
function syntheticPhoto(background: (column: number, row: number) => number): PixelData {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let row = 0; row < HEIGHT; row++) {
    for (let column = 0; column < WIDTH; column++) {
      const isFace = column > 12 && column < 36 && row > 12 && row < 52;
      const value = isFace ? 60 : background(column, row);
      data.set([value, value, value, 255], (row * WIDTH + column) * 4);
    }
  }
  return { data, width: WIDTH, height: HEIGHT };
}

describe('checkPasfotoBackground', () => {
  it('has no warning for a white plain background, whatever is in the middle', () => {
    const result = checkPasfotoBackground(syntheticPhoto(() => 250));
    expect(result.warning).toBeNull();
    expect(result.meanLuminance).toBeCloseTo(250, 0);
  });

  it('accepts a slightly grey, smooth background', () => {
    expect(
      checkPasfotoBackground(syntheticPhoto((column) => 225 + (column % 3))).warning,
    ).toBeNull();
  });

  it('warns for a dark background', () => {
    const result = checkPasfotoBackground(syntheticPhoto(() => 90));
    expect(result.warning).toBe(
      'Je achtergrond lijkt niet wit of effen; Nusuk kan de foto weigeren.',
    );
  });

  it('warns for a bright but busy background', () => {
    const result = checkPasfotoBackground(
      syntheticPhoto((column, row) => ((column + row) % 2 === 0 ? 255 : 120)),
    );
    expect(result.spread).toBeGreaterThan(30);
    expect(result.warning).not.toBeNull();
  });

  it('ignores shoulders along the bottom and lower sides', () => {
    const withShoulders = syntheticPhoto((column, row) => (row > 50 ? 40 : 250));
    expect(checkPasfotoBackground(withShoulders).warning).toBeNull();
  });

  it('only looks at the outer border', () => {
    const insideOnly = syntheticPhoto(() => 255);
    expect(checkPasfotoBackground(insideOnly).spread).toBeCloseTo(0, 5);
  });

  it('does not throw for an empty image', () => {
    expect(checkPasfotoBackground({ data: [], width: 0, height: 0 }).warning).toBeNull();
  });
});
