// Pure geometry of the square passport-photo crop (card #605). The crop is a
// square inside the source image, described by its centre and a zoom factor:
// zoom 1 is the largest square that fits, higher zooms shrink the square.
// The square never gets smaller than the 200 px output, so the photo is
// never upscaled.

import { PASSPORT_PHOTO_SIZE_PX } from './passport-photo-rules';

import type { ImageDimensions } from './jpeg-dimensions';

export interface CropState {
  centerX: number;
  centerY: number;
  zoom: number;
}

export interface CropRect {
  x: number;
  y: number;
  side: number;
}

const MIN_ZOOM = 1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Highest zoom that still leaves a square of at least the output size. */
export function maxZoomFor(image: ImageDimensions): number {
  return Math.max(MIN_ZOOM, Math.min(image.width, image.height) / PASSPORT_PHOTO_SIZE_PX);
}

function squareSide(image: ImageDimensions, zoom: number): number {
  return Math.min(image.width, image.height) / zoom;
}

/** The crop with its zoom in range and its square fully inside the image. */
export function clampCrop(image: ImageDimensions, crop: CropState): CropState {
  const zoom = clamp(crop.zoom, MIN_ZOOM, maxZoomFor(image));
  const half = squareSide(image, zoom) / 2;
  return {
    zoom,
    centerX: clamp(crop.centerX, half, image.width - half),
    centerY: clamp(crop.centerY, half, image.height - half),
  };
}

/** Centred, fully zoomed-out crop. */
export function initialCrop(image: ImageDimensions): CropState {
  return { centerX: image.width / 2, centerY: image.height / 2, zoom: MIN_ZOOM };
}

/** The source rectangle to draw into the 200 x 200 output. */
export function cropRect(image: ImageDimensions, crop: CropState): CropRect {
  const clamped = clampCrop(image, crop);
  const side = squareSide(image, clamped.zoom);
  return { x: clamped.centerX - side / 2, y: clamped.centerY - side / 2, side };
}

/** Moves the crop when the user drags the photo by (dx, dy) viewport pixels. */
export function panCrop(
  image: ImageDimensions,
  crop: CropState,
  drag: { dx: number; dy: number; viewportPx: number },
): CropState {
  const sourcePxPerViewportPx = squareSide(image, clampCrop(image, crop).zoom) / drag.viewportPx;
  return clampCrop(image, {
    ...crop,
    centerX: crop.centerX - drag.dx * sourcePxPerViewportPx,
    centerY: crop.centerY - drag.dy * sourcePxPerViewportPx,
  });
}

/** Changes the zoom around the current centre. */
export function zoomCrop(image: ImageDimensions, crop: CropState, zoom: number): CropState {
  return clampCrop(image, { ...crop, zoom });
}
