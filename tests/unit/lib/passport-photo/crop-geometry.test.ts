/* eslint-disable no-magic-numbers -- literal pixel sizes, byte sizes and JPEG bytes are the test fixtures */
import { describe, expect, it } from 'vitest';

import {
  cropRect,
  initialCrop,
  maxZoomFor,
  panCrop,
  zoomCrop,
} from '@/lib/passport-photo/crop-geometry';
import { validateSourceDimensions } from '@/lib/passport-photo/passport-photo-rules';

const LANDSCAPE = { width: 1200, height: 800 };

describe('crop geometry', () => {
  it('starts with the largest centred square', () => {
    expect(cropRect(LANDSCAPE, initialCrop(LANDSCAPE))).toEqual({ x: 200, y: 0, side: 800 });
  });

  it('never zooms past the 200 px output (no upscaling)', () => {
    expect(maxZoomFor(LANDSCAPE)).toBe(4);
    const zoomed = zoomCrop(LANDSCAPE, initialCrop(LANDSCAPE), 10);
    expect(cropRect(LANDSCAPE, zoomed).side).toBe(200);
  });

  it('moves the square opposite to the drag and keeps it inside the photo', () => {
    const zoomed = zoomCrop(LANDSCAPE, initialCrop(LANDSCAPE), 2);
    const moved = panCrop(LANDSCAPE, zoomed, { dx: 140, dy: 0, viewportPx: 280 });
    expect(cropRect(LANDSCAPE, moved)).toEqual({ x: 200, y: 200, side: 400 });
    const pastEdge = panCrop(LANDSCAPE, moved, { dx: 1000, dy: -1000, viewportPx: 280 });
    expect(cropRect(LANDSCAPE, pastEdge)).toEqual({ x: 0, y: 400, side: 400 });
  });
});

describe('validateSourceDimensions', () => {
  it('refuses a photo smaller than 400 x 400 and names the minimum', () => {
    expect(validateSourceDimensions(150, 150)).toContain('400 x 400');
    expect(validateSourceDimensions(1200, 399)).toContain('400 x 400');
    expect(validateSourceDimensions(400, 400)).toBeNull();
  });
});
