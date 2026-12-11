/* eslint-disable no-magic-numbers -- pixel sizes are the fixtures */
import { describe, expect, it } from 'vitest';

import { readPngDimensions, startsAsPng } from '@/lib/passport-photo/png-dimensions';

import { fakeJpeg, fakePng } from './fixtures';

describe('readPngDimensions', () => {
  it('reads width and height from the IHDR chunk', () => {
    expect(readPngDimensions(fakePng(480, 640))).toEqual({ width: 480, height: 640 });
    expect(readPngDimensions(fakePng(70_000, 3))).toEqual({ width: 70_000, height: 3 });
  });

  it('returns null for other or broken bytes', () => {
    expect(readPngDimensions(fakeJpeg(480, 640))).toBeNull();
    expect(readPngDimensions(fakePng(480, 640).slice(0, 20))).toBeNull();
    expect(readPngDimensions(fakePng(0, 640))).toBeNull();
    expect(startsAsPng(new Uint8Array())).toBe(false);
  });
});
