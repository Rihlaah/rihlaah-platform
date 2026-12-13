/* eslint-disable no-magic-numbers -- pixel sizes are the fixtures */
import { describe, expect, it } from 'vitest';

import { fullRect, moveRect, resizeRect } from '@/lib/hajj-photo/free-rect-geometry';
import {
  clampCropForTarget,
  cropRectForTarget,
  maxZoomForTarget,
  nudgeCropForTarget,
  panCropForTarget,
} from '@/lib/passport-photo/target-crop-geometry';

const TARGET = { width: 480, height: 640 };
const PORTRAIT = { width: 3000, height: 4000 };
const LANDSCAPE = { width: 4000, height: 3000 };

describe('target crop geometry (3:4)', () => {
  it('starts with the largest 3:4 rectangle, centred', () => {
    const start = { centerX: 1500, centerY: 2000, zoom: 1 };
    expect(cropRectForTarget({ image: PORTRAIT, target: TARGET }, start)).toEqual({
      x: 0,
      y: 0,
      width: 3000,
      height: 4000,
    });
    const landscape = cropRectForTarget(
      { image: LANDSCAPE, target: TARGET },
      {
        centerX: 2000,
        centerY: 1500,
        zoom: 1,
      },
    );
    expect(landscape).toEqual({ x: 875, y: 0, width: 2250, height: 3000 });
  });

  it('keeps the 3:4 ratio at any zoom and never upscales', () => {
    expect(maxZoomForTarget({ image: PORTRAIT, target: TARGET })).toBeCloseTo(6.25);
    const rect = cropRectForTarget(
      { image: PORTRAIT, target: TARGET },
      { centerX: 1500, centerY: 2000, zoom: 99 },
    );
    expect(rect.width).toBeCloseTo(480);
    expect(rect.width / rect.height).toBeCloseTo(0.75);
  });

  it('keeps the rectangle inside the image when panning and nudging', () => {
    const zoomed = { centerX: 1500, centerY: 2000, zoom: 2 };
    const panned = panCropForTarget({ image: PORTRAIT, target: TARGET }, zoomed, {
      dx: 5000,
      dy: -5000,
      viewportWidthPx: 300,
    });
    const rect = cropRectForTarget({ image: PORTRAIT, target: TARGET }, panned);
    expect(rect.x).toBeCloseTo(0);
    expect(rect.y + rect.height).toBeLessThanOrEqual(4000.0001);
    const nudged = nudgeCropForTarget({ image: PORTRAIT, target: TARGET }, zoomed, {
      direction: 'right',
      stepFraction: 0.1,
    });
    expect(nudged.centerX).toBeCloseTo(1500 + 150);
    expect(
      clampCropForTarget(
        { image: PORTRAIT, target: TARGET },
        { centerX: -50, centerY: 99999, zoom: 1 },
      ),
    ).toMatchObject({ centerX: 1500, centerY: 2000 });
  });
});

describe('free rectangle geometry', () => {
  it('starts as the whole photo', () => {
    expect(fullRect(LANDSCAPE)).toEqual({ x: 0, y: 0, width: 4000, height: 3000 });
  });

  it('moves inside the image only', () => {
    const rect = { x: 100, y: 100, width: 1000, height: 800 };
    expect(moveRect(LANDSCAPE, rect, { dx: -500, dy: 99999 })).toEqual({
      x: 0,
      y: 2200,
      width: 1000,
      height: 800,
    });
  });

  it('resizes from a corner while the opposite corner stays', () => {
    const rect = { x: 1000, y: 1000, width: 1000, height: 1000 };
    expect(resizeRect(LANDSCAPE, rect, { corner: 'se', dx: 200, dy: -300 })).toEqual({
      x: 1000,
      y: 1000,
      width: 1200,
      height: 700,
    });
    expect(resizeRect(LANDSCAPE, rect, { corner: 'nw', dx: -2000, dy: 100 })).toEqual({
      x: 0,
      y: 1100,
      width: 2000,
      height: 900,
    });
  });

  it('never gets smaller than the minimum side or leaves the image', () => {
    const rect = { x: 1000, y: 1000, width: 1000, height: 1000 };
    expect(resizeRect(LANDSCAPE, rect, { corner: 'se', dx: -5000, dy: -5000 })).toMatchObject({
      width: 120,
      height: 120,
    });
    expect(resizeRect(LANDSCAPE, rect, { corner: 'se', dx: 9000, dy: 9000 })).toMatchObject({
      width: 3000,
      height: 2000,
    });
  });
});
