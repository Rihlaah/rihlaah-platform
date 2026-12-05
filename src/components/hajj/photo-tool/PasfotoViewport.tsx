'use client';

import { usePointerDrag } from '@/hooks/hajj-photo/usePointerDrag';

import PasfotoFaceOverlay from './PasfotoFaceOverlay';

import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';
import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

export const VIEWPORT_WIDTH_PX = 270;
const VIEWPORT_HEIGHT_PX = 360;

interface PasfotoViewportProps {
  source: PassportPhotoSource;
  rect: TargetCropRect;
  onPan: (delta: { dx: number; dy: number }) => void;
  onKeyDown: (event: React.KeyboardEvent) => void;
}

function imageStyle(rect: TargetCropRect, source: PassportPhotoSource): React.CSSProperties {
  const scale = VIEWPORT_WIDTH_PX / rect.width;
  return {
    position: 'absolute',
    maxWidth: 'none',
    width: source.dimensions.width * scale,
    height: source.dimensions.height * scale,
    left: -rect.x * scale,
    top: -rect.y * scale,
  };
}

/** The 3:4 window onto the photo: drag to move, with the face-shaped overlay on top. */
export default function PasfotoViewport({ source, rect, onPan, onKeyDown }: PasfotoViewportProps) {
  const drag = usePointerDrag(onPan);
  return (
    <div
      role="application"
      tabIndex={0}
      aria-label="Foto bijsnijden. Sleep de foto of gebruik de pijltjestoetsen."
      onKeyDown={onKeyDown}
      className="relative cursor-move touch-none overflow-hidden rounded-lg bg-gray-100 select-none"
      style={{ width: VIEWPORT_WIDTH_PX, height: VIEWPORT_HEIGHT_PX }}
      data-testid="pasfoto-crop-frame"
      {...drag}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
      <img src={source.objectUrl} alt="" draggable={false} style={imageStyle(rect, source)} />
      <PasfotoFaceOverlay />
    </div>
  );
}
