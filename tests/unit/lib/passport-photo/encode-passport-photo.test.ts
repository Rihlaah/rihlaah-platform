/* eslint-disable no-magic-numbers -- literal pixel sizes, byte sizes and JPEG bytes are the test fixtures */
import { describe, expect, it, vi } from 'vitest';

import {
  encodePassportPhoto,
  PassportPhotoEncodingError,
} from '@/lib/passport-photo/encode-passport-photo';

import type { PhotoCanvas } from '@/lib/passport-photo/encode-passport-photo';

const KB = 1024;

/** A canvas whose JPEG size depends only on the requested quality. */
function mockCanvas(sizeForQuality: (quality: number) => number) {
  const context = {
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    fillStyle: '',
    imageSmoothingQuality: 'low' as ImageSmoothingQuality,
  };
  const qualities: number[] = [];
  const canvas: PhotoCanvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toBlob: (callback, type, quality = 1) => {
      qualities.push(quality);
      callback(new Blob([new Uint8Array(sizeForQuality(quality))], { type }));
    },
  };
  return { canvas, context, qualities };
}

const SOURCE = {} as CanvasImageSource;
const RECT = { x: 100, y: 50, side: 600 };

describe('encodePassportPhoto', () => {
  it('draws the crop into a 200 x 200 canvas and returns the first JPEG under 100 KB', async () => {
    const { canvas, context, qualities } = mockCanvas((quality) => Math.round(quality * 150 * KB));
    const blob = await encodePassportPhoto({
      source: SOURCE,
      rect: RECT,
      createCanvas: () => canvas,
    });

    expect(canvas.width).toBe(200);
    expect(canvas.height).toBe(200);
    expect(context.drawImage).toHaveBeenCalledWith(SOURCE, 100, 50, 600, 600, 0, 0, 200, 200);
    expect(qualities).toEqual([0.92, 0.85, 0.75, 0.65]);
    expect(blob.type).toBe('image/jpeg');
    expect(blob.size).toBeLessThanOrEqual(100 * KB);
    expect(blob.size).toBeGreaterThanOrEqual(5 * KB);
  });

  it('keeps the first quality when it already fits', async () => {
    const { canvas, qualities } = mockCanvas(() => 40 * KB);
    await encodePassportPhoto({ source: SOURCE, rect: RECT, createCanvas: () => canvas });
    expect(qualities).toEqual([0.92]);
  });

  it('asks for another photo when even the lowest quality is over 100 KB', async () => {
    const { canvas } = mockCanvas(() => 120 * KB);
    await expect(
      encodePassportPhoto({ source: SOURCE, rect: RECT, createCanvas: () => canvas }),
    ).rejects.toEqual(new PassportPhotoEncodingError('too_large'));
  });

  it('retries at the best quality when the photo comes out under 5 KB', async () => {
    const { canvas, qualities } = mockCanvas((quality) => (quality === 1 ? 6 * KB : 3 * KB));
    const blob = await encodePassportPhoto({
      source: SOURCE,
      rect: RECT,
      createCanvas: () => canvas,
    });
    expect(qualities).toEqual([0.92, 1]);
    expect(blob.size).toBe(6 * KB);
  });

  it('refuses a photo that stays under 5 KB', async () => {
    const { canvas } = mockCanvas(() => 2 * KB);
    await expect(
      encodePassportPhoto({ source: SOURCE, rect: RECT, createCanvas: () => canvas }),
    ).rejects.toEqual(new PassportPhotoEncodingError('too_small'));
  });
});
