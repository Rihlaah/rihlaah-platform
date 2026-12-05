// Card #683: the free rectangular crop of the passport photo. The rectangle lives in source-image
// pixels and always stays inside the image and above a minimum size.

import type { ImageDimensions } from '@/lib/passport-photo/jpeg-dimensions';
import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

export type RectCorner = 'nw' | 'ne' | 'sw' | 'se';

export const MIN_FREE_RECT_SIDE_PX = 120;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** The whole photo ("Hele foto"). */
export function fullRect(image: ImageDimensions): TargetCropRect {
  return { x: 0, y: 0, width: image.width, height: image.height };
}

/** Moves the rectangle by (dx, dy) source pixels, keeping it inside the image. */
export function moveRect(
  image: ImageDimensions,
  rect: TargetCropRect,
  delta: { dx: number; dy: number },
): TargetCropRect {
  return {
    ...rect,
    x: clamp(rect.x + delta.dx, 0, image.width - rect.width),
    y: clamp(rect.y + delta.dy, 0, image.height - rect.height),
  };
}

function minSideFor(image: ImageDimensions): number {
  return Math.min(MIN_FREE_RECT_SIDE_PX, image.width, image.height);
}

function resizeEdges(rect: TargetCropRect, corner: RectCorner, delta: { dx: number; dy: number }) {
  const movesLeft = corner === 'nw' || corner === 'sw';
  const movesTop = corner === 'nw' || corner === 'ne';
  return {
    left: rect.x + (movesLeft ? delta.dx : 0),
    right: rect.x + rect.width + (movesLeft ? 0 : delta.dx),
    top: rect.y + (movesTop ? delta.dy : 0),
    bottom: rect.y + rect.height + (movesTop ? 0 : delta.dy),
    movesLeft,
    movesTop,
  };
}

/** Drags one corner by (dx, dy) source pixels; the opposite corner stays put. */
export function resizeRect(
  image: ImageDimensions,
  rect: TargetCropRect,
  drag: { corner: RectCorner; dx: number; dy: number },
): TargetCropRect {
  const minSide = minSideFor(image);
  const edges = resizeEdges(rect, drag.corner, drag);
  const left = edges.movesLeft ? clamp(edges.left, 0, edges.right - minSide) : edges.left;
  const right = edges.movesLeft
    ? edges.right
    : clamp(edges.right, edges.left + minSide, image.width);
  const top = edges.movesTop ? clamp(edges.top, 0, edges.bottom - minSide) : edges.top;
  const bottom = edges.movesTop
    ? edges.bottom
    : clamp(edges.bottom, edges.top + minSide, image.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
