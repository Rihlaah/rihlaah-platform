'use client';

import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { usePointerDrag } from '@/hooks/hajj-photo/usePointerDrag';

import PassportCropHandle from './PassportCropHandle';

import type { RectCorner } from '@/lib/hajj-photo/free-rect-geometry';
import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

const CORNERS: RectCorner[] = ['nw', 'ne', 'sw', 'se'];

interface PassportCropOverlayProps {
  rect: TargetCropRect;
  imageWidth: number;
  imageHeight: number;
  onMove: (delta: { dx: number; dy: number }) => void;
  onCorner: (corner: RectCorner, delta: { dx: number; dy: number }, isKeyboard: boolean) => void;
}

function percent(part: number, whole: number): string {
  return `${(part / whole) * 100}%`;
}

/** The crop rectangle on top of the photo: dimmed outside, a data-page guide inside, four corner handles. */
export default function PassportCropOverlay({
  rect,
  imageWidth,
  imageHeight,
  onMove,
  onCorner,
}: PassportCropOverlayProps) {
  const copy = useHajjCopy();
  const drag = usePointerDrag(onMove);
  return (
    <div
      className="absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
      style={{
        left: percent(rect.x, imageWidth),
        top: percent(rect.y, imageHeight),
        width: percent(rect.width, imageWidth),
        height: percent(rect.height, imageHeight),
      }}
      data-testid="passport-crop-rect"
      {...drag}
    >
      <div className="pointer-events-none absolute inset-[6%] border border-dashed border-white/90" />
      <span className="pointer-events-none absolute right-[8%] bottom-[8%] left-[8%] rounded bg-black/55 px-1 text-center text-[11px] leading-tight text-white">
        {copy('photo.crop.guideLabel')}
      </span>
      {CORNERS.map((corner) => (
        <PassportCropHandle key={corner} corner={corner} onDrag={onCorner} />
      ))}
    </div>
  );
}
