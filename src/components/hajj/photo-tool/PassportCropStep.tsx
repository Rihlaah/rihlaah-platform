'use client';

import { MUTED, SECONDARY_BUTTON } from '@/lib/hajj-photo/photo-tool-classes';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { usePassportCropHandlers } from '@/hooks/hajj-photo/usePassportCropHandlers';

import PassportCropOverlay from './PassportCropOverlay';

import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';
import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';

interface PassportCropStepProps {
  source: PassportPhotoSource;
  rect: TargetCropRect;
  onRectChange: (rect: TargetCropRect) => void;
  onRotate: () => void;
  onReset: () => void;
}

export default function PassportCropStep({
  source,
  rect,
  onRectChange,
  onRotate,
  onReset,
}: PassportCropStepProps) {
  const copy = useHajjCopy();
  const { width, height } = source.dimensions;
  const { stage, onMove, onCorner } = usePassportCropHandlers({
    image: source.dimensions,
    rect,
    onRectChange,
  });
  return (
    <div className="flex flex-col items-center gap-4">
      <p className={`text-center text-sm ${MUTED}`}>
        Sleep de hoeken tot alleen de gegevenspagina overblijft. Beide coderegels onderaan moeten
        zichtbaar zijn.
      </p>
      {/* The padding gives the corner handles room, and the clip keeps the dimming inside the box. */}
      <div className="relative w-full max-w-[600px] touch-none overflow-hidden p-5 select-none">
        <div ref={stage} className="relative" data-testid="passport-crop-stage">
          {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
          <img
            src={source.objectUrl}
            alt={copy('Foto van uw paspoort', 'Foto van je paspoort')}
            draggable={false}
            className="block w-full"
          />
          <PassportCropOverlay
            rect={rect}
            imageWidth={width}
            imageHeight={height}
            onMove={onMove}
            onCorner={onCorner}
          />
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={onRotate}>
          Draaien
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={onReset}>
          Hele foto
        </button>
      </div>
    </div>
  );
}
