'use client';

// Card #683: turns drags on the passport crop (client pixels) into rectangle changes (source pixels).

import { useRef } from 'react';

import { moveRect, resizeRect } from '@/lib/hajj-photo/free-rect-geometry';

import type { RectCorner } from '@/lib/hajj-photo/free-rect-geometry';
import type { ImageDimensions } from '@/lib/passport-photo/jpeg-dimensions';
import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

const KEYBOARD_STEP_SHARE = 0.01;

type Delta = { dx: number; dy: number };

export function usePassportCropHandlers(input: {
  image: ImageDimensions;
  rect: TargetCropRect;
  onRectChange: (rect: TargetCropRect) => void;
}) {
  const { image, rect, onRectChange } = input;
  const stage = useRef<HTMLDivElement>(null);
  /** Source pixels per client pixel, measured when needed so resizing the window just works. */
  const sourcePerClientPx = () =>
    image.width / (stage.current?.getBoundingClientRect().width || image.width);
  const onMove = ({ dx, dy }: Delta) => {
    const factor = sourcePerClientPx();
    onRectChange(moveRect(image, rect, { dx: dx * factor, dy: dy * factor }));
  };
  const onCorner = (corner: RectCorner, delta: Delta, isKeyboard: boolean) => {
    const factor = isKeyboard ? image.width * KEYBOARD_STEP_SHARE : sourcePerClientPx();
    onRectChange(resizeRect(image, rect, { corner, dx: delta.dx * factor, dy: delta.dy * factor }));
  };
  return { stage, onMove, onCorner };
}
