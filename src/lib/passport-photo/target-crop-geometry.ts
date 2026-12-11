// Card #683: the crop maths of crop-geometry.ts for any output size, not only the 200 x 200 square.
// The crop keeps the aspect ratio of the target; zoom 1 is the largest such rectangle that fits in the
// image and the rectangle never gets smaller than the output, so the photo is never upscaled.

import type { CropState } from './crop-geometry';
import type { ImageDimensions } from './jpeg-dimensions';

export interface CropTarget {
  width: number;
  height: number;
}

/** The photo and the output the crop has to fill. */
export interface CropFrame {
  image: ImageDimensions;
  target: CropTarget;
}

export interface TargetCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type NudgeDirection = 'up' | 'down' | 'left' | 'right';

const MIN_ZOOM = 1;
const HALF = 2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function baseWidth({ image, target }: CropFrame): number {
  return Math.min(image.width, (image.height * target.width) / target.height);
}

function rectWidth(frame: CropFrame, zoom: number): number {
  return baseWidth(frame) / zoom;
}

/** Highest zoom that still leaves a crop of at least the output width. */
export function maxZoomForTarget(frame: CropFrame): number {
  return Math.max(MIN_ZOOM, baseWidth(frame) / frame.target.width);
}

/** The crop with its zoom in range and its rectangle fully inside the image. */
export function clampCropForTarget(frame: CropFrame, crop: CropState): CropState {
  const zoom = clamp(crop.zoom, MIN_ZOOM, maxZoomForTarget(frame));
  const halfWidth = rectWidth(frame, zoom) / HALF;
  const halfHeight = (halfWidth * frame.target.height) / frame.target.width;
  return {
    zoom,
    centerX: clamp(crop.centerX, halfWidth, frame.image.width - halfWidth),
    centerY: clamp(crop.centerY, halfHeight, frame.image.height - halfHeight),
  };
}

/** The source rectangle to draw into the target. */
export function cropRectForTarget(frame: CropFrame, crop: CropState): TargetCropRect {
  const clamped = clampCropForTarget(frame, crop);
  const width = rectWidth(frame, clamped.zoom);
  const height = (width * frame.target.height) / frame.target.width;
  return { x: clamped.centerX - width / HALF, y: clamped.centerY - height / HALF, width, height };
}

/** Moves the crop when the user drags the photo by (dx, dy) viewport pixels. */
export function panCropForTarget(
  frame: CropFrame,
  crop: CropState,
  drag: { dx: number; dy: number; viewportWidthPx: number },
): CropState {
  const width = rectWidth(frame, clampCropForTarget(frame, crop).zoom);
  const sourcePxPerViewportPx = width / drag.viewportWidthPx;
  return clampCropForTarget(frame, {
    ...crop,
    centerX: crop.centerX - drag.dx * sourcePxPerViewportPx,
    centerY: crop.centerY - drag.dy * sourcePxPerViewportPx,
  });
}

/** Moves the crop one step (a fraction of the crop width) in a direction. */
export function nudgeCropForTarget(
  frame: CropFrame,
  crop: CropState,
  move: { direction: NudgeDirection; stepFraction: number },
): CropState {
  const step = rectWidth(frame, clampCropForTarget(frame, crop).zoom) * move.stepFraction;
  const deltas: Record<NudgeDirection, { x: number; y: number }> = {
    up: { x: 0, y: -step },
    down: { x: 0, y: step },
    left: { x: -step, y: 0 },
    right: { x: step, y: 0 },
  };
  const delta = deltas[move.direction];
  return clampCropForTarget(frame, {
    ...crop,
    centerX: crop.centerX + delta.x,
    centerY: crop.centerY + delta.y,
  });
}

/** Changes the zoom around the current centre. */
export function zoomCropForTarget(frame: CropFrame, crop: CropState, zoom: number): CropState {
  return clampCropForTarget(frame, { ...crop, zoom });
}
