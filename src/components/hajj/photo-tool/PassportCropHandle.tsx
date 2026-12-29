'use client';

import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { usePointerDrag } from '@/hooks/hajj-photo/usePointerDrag';

import type { RectCorner } from '@/lib/hajj-photo/free-rect-geometry';

// The handles sit on the corners of a photo, and a photo is never mirrored: they stay physical.
const POSITION: Record<RectCorner, string> = {
  nw: '-left-5 -top-5',
  ne: '-right-5 -top-5',
  sw: '-left-5 -bottom-5',
  se: '-right-5 -bottom-5',
};
const KEY_STEPS: Record<string, { dx: number; dy: number }> = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
};

interface PassportCropHandleProps {
  corner: RectCorner;
  /** Called with a movement in client pixels (drag) or as a keyboard step (+-1 unit scaled by the caller). */
  onDrag: (corner: RectCorner, delta: { dx: number; dy: number }, isKeyboard: boolean) => void;
}

/** A 44 px touch target on a corner of the passport crop; drag it or use the arrow keys. */
export default function PassportCropHandle({ corner, onDrag }: PassportCropHandleProps) {
  const copy = useHajjCopy();
  const drag = usePointerDrag((delta) => onDrag(corner, delta, false));
  return (
    <button
      type="button"
      aria-label={copy(`photo.crop.cornerHandle.${corner}`)}
      data-testid={`passport-handle-${corner}`}
      className={`absolute ${POSITION[corner]} flex h-11 w-11 cursor-pointer touch-none items-center justify-center`}
      onKeyDown={(event) => {
        const step = KEY_STEPS[event.key];
        if (step) {
          event.preventDefault();
          onDrag(corner, step, true);
        }
      }}
      {...drag}
    >
      <span className="h-5 w-5 rounded-full border-2 border-white bg-[color:var(--hajj-accent,#1f2937)] shadow" />
    </button>
  );
}
