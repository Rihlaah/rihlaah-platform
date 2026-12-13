'use client';

import {
  cropRectForTarget,
  nudgeCropForTarget,
  panCropForTarget,
  zoomCropForTarget,
} from '@/lib/passport-photo/target-crop-geometry';
import { HajjText } from '@/components/hajj/shell/HajjCopy';
import { PASFOTO_TARGET } from '@/hooks/hajj-photo/useFinishPhoto';

import CropNudgeButtons from './CropNudgeButtons';
import PasfotoLivePreview from './PasfotoLivePreview';
import PasfotoViewport, { VIEWPORT_WIDTH_PX } from './PasfotoViewport';

import type { CropState } from '@/lib/passport-photo/crop-geometry';
import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';
import type { NudgeDirection } from '@/lib/passport-photo/target-crop-geometry';

const ZOOM_FACTOR = 1.15;
const NUDGE_STEP = 0.06;

// The arrows move the PHOTO, so the crop window moves the other way.
const OPPOSITE: Record<NudgeDirection, NudgeDirection> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};
const KEY_TO_DIRECTION: Record<string, NudgeDirection> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

interface PasfotoCropStepProps {
  source: PassportPhotoSource;
  crop: CropState;
  onCropChange: (crop: CropState) => void;
}

export default function PasfotoCropStep({ source, crop, onCropChange }: PasfotoCropStepProps) {
  const frame = { image: source.dimensions, target: PASFOTO_TARGET };
  const move = (direction: NudgeDirection) =>
    onCropChange(
      nudgeCropForTarget(frame, crop, { direction: OPPOSITE[direction], stepFraction: NUDGE_STEP }),
    );
  const zoom = (direction: 'in' | 'out') =>
    onCropChange(
      zoomCropForTarget(
        frame,
        crop,
        direction === 'in' ? crop.zoom * ZOOM_FACTOR : crop.zoom / ZOOM_FACTOR,
      ),
    );
  const rect = cropRectForTarget(frame, crop);
  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-center font-medium text-[color:var(--hajj-ink,#1f2937)]">
        <HajjText formal="Zet uw gezicht in het midden" informal="Zet je gezicht in het midden" />
      </p>
      <div className="flex flex-wrap items-start justify-center gap-5">
        <PasfotoViewport
          source={source}
          rect={rect}
          onPan={({ dx, dy }) =>
            onCropChange(
              panCropForTarget(frame, crop, { dx, dy, viewportWidthPx: VIEWPORT_WIDTH_PX }),
            )
          }
          onKeyDown={(event) => {
            const direction = KEY_TO_DIRECTION[event.key];
            if (direction) {
              event.preventDefault();
              move(direction);
            }
          }}
        />
        <PasfotoLivePreview image={source.image} rect={rect} />
      </div>
      <CropNudgeButtons onMove={move} onZoom={zoom} />
    </div>
  );
}
