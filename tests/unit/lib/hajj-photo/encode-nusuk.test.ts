/* eslint-disable no-magic-numbers -- pixel and byte sizes are the fixtures */
import { describe, expect, it, vi } from 'vitest';

import { encodeNusukPasfoto } from '@/lib/hajj-photo/encode-nusuk-pasfoto';
import { encodeNusukPassport, passportOutputSize } from '@/lib/hajj-photo/encode-nusuk-passport';

import type { PhotoCanvas } from '@/lib/passport-photo/encode-passport-photo';

const MIB = 1024 * 1024;
const SOURCE = {} as CanvasImageSource;

interface MockCanvas extends PhotoCanvas {
  draws: unknown[][];
}

/** A canvas that records its draws; `sizeOf` decides the encoded byte size from the canvas state. */
function mockCanvasFactory(sizeOf: (canvas: MockCanvas, quality?: number) => number) {
  const canvases: MockCanvas[] = [];
  const create = (): PhotoCanvas => {
    const draws: unknown[][] = [];
    const context = {
      drawImage: vi.fn((...args: unknown[]) => draws.push(args)),
      fillRect: vi.fn(),
      fillStyle: '',
      imageSmoothingQuality: 'low' as ImageSmoothingQuality,
    };
    const canvas: MockCanvas = {
      width: 0,
      height: 0,
      draws,
      getContext: () => context,
      toBlob: (callback, type, quality) => {
        callback(new Blob([new Uint8Array(sizeOf(canvas, quality))], { type }));
      },
    };
    canvases.push(canvas);
    return canvas;
  };
  return { create, canvases };
}

const RECT = { x: 0, y: 0, width: 2250, height: 3000 };

describe('encodeNusukPasfoto', () => {
  it('returns a 480 x 640 PNG straight away when it fits', async () => {
    const { create, canvases } = mockCanvasFactory(() => 400_000);
    const result = await encodeNusukPasfoto({ source: SOURCE, rect: RECT, createCanvas: create });
    expect(result).toMatchObject({ width: 480, height: 640 });
    expect(result.blob.type).toBe('image/png');
    expect(canvases).toHaveLength(1);
    expect(canvases[0].draws[0]).toEqual([SOURCE, 0, 0, 2250, 3000, 0, 0, 480, 640]);
  });

  it('lowers the detail inside the same frame when the PNG is over 1 MB', async () => {
    // the frame is heavy until what was drawn into it came from a scratch canvas under 300 px wide
    const { create, canvases } = mockCanvasFactory((canvas) => {
      const last = canvas.draws.at(-1);
      const drawnFrom = last?.[0] as PhotoCanvas | undefined;
      return drawnFrom && drawnFrom.width < 300 ? 600_000 : 1.4 * MIB;
    });
    const result = await encodeNusukPasfoto({ source: SOURCE, rect: RECT, createCanvas: create });
    expect(result.width).toBe(480);
    expect(result.height).toBe(640);
    expect(result.blob.size).toBeLessThanOrEqual(MIB);
    const [frame, scratch] = canvases;
    expect(frame.width).toBe(480);
    expect(frame.height).toBe(640);
    expect(scratch.width).toBeLessThan(300);
    expect(scratch.width / scratch.height).toBeCloseTo(0.75, 1);
  });

  it('gives up with too_large when nothing fits', async () => {
    const { create } = mockCanvasFactory(() => 2 * MIB);
    await expect(
      encodeNusukPasfoto({ source: SOURCE, rect: RECT, createCanvas: create }),
    ).rejects.toMatchObject({ reason: 'too_large' });
  });
});

describe('encodeNusukPassport', () => {
  it('scales the longest side down to 1200 px and never up', () => {
    expect(passportOutputSize({ x: 0, y: 0, width: 4000, height: 3000 })).toEqual({
      width: 1200,
      height: 900,
    });
    expect(passportOutputSize({ x: 0, y: 0, width: 800, height: 1500 })).toEqual({
      width: 640,
      height: 1200,
    });
    expect(passportOutputSize({ x: 0, y: 0, width: 600, height: 400 })).toEqual({
      width: 600,
      height: 400,
    });
  });

  it('walks the quality ladder until the JPEG fits', async () => {
    const qualities: Array<number | undefined> = [];
    const { create } = mockCanvasFactory((_canvas, quality) => {
      qualities.push(quality);
      return Math.round((quality ?? 1) * 1.6 * MIB);
    });
    const result = await encodeNusukPassport({
      source: SOURCE,
      rect: { x: 0, y: 0, width: 4000, height: 3000 },
      createCanvas: create,
    });
    expect(result).toMatchObject({ width: 1200, height: 900 });
    expect(result.blob.type).toBe('image/jpeg');
    expect(result.blob.size).toBeLessThanOrEqual(MIB);
    expect(qualities).toEqual([0.92, 0.85, 0.75, 0.65, 0.55]);
  });

  it('shrinks the picture when even the lowest quality is too heavy', async () => {
    const { create } = mockCanvasFactory((canvas) => (canvas.width > 1000 ? 2 * MIB : 500_000));
    const result = await encodeNusukPassport({
      source: SOURCE,
      rect: { x: 0, y: 0, width: 4000, height: 3000 },
      createCanvas: create,
    });
    expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(1200);
    expect(result.width).toBeLessThanOrEqual(1000);
    expect(result.width / result.height).toBeCloseTo(4 / 3, 1);
  });

  it('gives up with too_large when nothing fits', async () => {
    const { create } = mockCanvasFactory(() => 2 * MIB);
    await expect(
      encodeNusukPassport({ source: SOURCE, rect: RECT, createCanvas: create }),
    ).rejects.toMatchObject({ reason: 'too_large' });
  });
});
