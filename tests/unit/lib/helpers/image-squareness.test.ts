import { describe, expect, it } from 'vitest';

import { isSquareImage } from '@/lib/helpers/image-squareness';

describe('isSquareImage', () => {
  it('accepts equal sides', () => {
    expect(isSquareImage({ width: 512, height: 512 })).toBe(true);
  });

  it('accepts a difference of a pixel or two from rounding', () => {
    expect(isSquareImage({ width: 512, height: 510 })).toBe(true);
  });

  it('rejects a wide logo', () => {
    expect(isSquareImage({ width: 400, height: 200 })).toBe(false);
  });

  it('rejects a tall image', () => {
    expect(isSquareImage({ width: 200, height: 400 })).toBe(false);
  });

  it('rejects an image without size', () => {
    expect(isSquareImage({ width: 0, height: 0 })).toBe(false);
  });
});
