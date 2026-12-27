'use client';

// The photo in its frame while it is cropped: drag or use the arrow keys. The pasfoto moves behind a
// fixed 3:4 window; on the passport the four corners are dragged.

import { TRAVELLER_PHOTO_COPY } from '@/lib/hajj-photo/traveller-photo-copy';
import {
  cropRectForTarget,
  nudgeCropForTarget,
  panCropForTarget,
} from '@/lib/passport-photo/target-crop-geometry';
import { PASFOTO_TARGET } from '@/hooks/hajj-photo/useFinishPhoto';
import { usePassportCropHandlers } from '@/hooks/hajj-photo/usePassportCropHandlers';
import { usePointerDrag } from '@/hooks/hajj-photo/usePointerDrag';

import { useIsTravellerPhoto } from './PhotoSubject';

import type { RectCorner } from '@/lib/hajj-photo/free-rect-geometry';
import type { CropState } from '@/lib/passport-photo/crop-geometry';
import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';
import type { TargetCropRect } from '@/lib/passport-photo/target-crop-geometry';
import type { KeyboardEvent } from 'react';

const NUDGE = 0.04;
const percent = (share: number) => `${share * 100}%`;
const KEY_STEPS: Record<string, { dx: number; dy: number }> = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
};
// The photo follows the arrow, so the window over it moves the other way.
const KEY_DIRECTIONS = {
  ArrowUp: 'down',
  ArrowDown: 'up',
  ArrowLeft: 'right',
  ArrowRight: 'left',
} as const;

export function PasfotoFrame({
  source,
  crop,
  onCrop,
}: {
  source: PassportPhotoSource;
  crop: CropState;
  onCrop: (crop: CropState) => void;
}) {
  const frame = { image: source.dimensions, target: PASFOTO_TARGET };
  const rect = cropRectForTarget(frame, crop);
  const drag = usePointerDrag(({ dx, dy }) => {
    const viewportWidthPx = document.querySelector('[data-crop-window]')?.clientWidth || 1;
    onCrop(panCropForTarget(frame, crop, { dx, dy, viewportWidthPx }));
  });
  const onKeyDown = (event: KeyboardEvent) => {
    const direction = KEY_DIRECTIONS[event.key as keyof typeof KEY_DIRECTIONS];
    if (direction) {
      event.preventDefault();
      onCrop(nudgeCropForTarget(frame, crop, { direction, stepFraction: NUDGE }));
    }
  };
  return (
    <div
      className="h-frame h-frame--pasfoto is-crop"
      data-crop-window
      tabIndex={0}
      role="group"
      aria-label="Foto bijsnijden. Sleep de foto of gebruik de pijltjestoetsen."
      onKeyDown={onKeyDown}
      {...drag}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
      <img
        className="ph-no-capture"
        src={source.objectUrl}
        alt=""
        draggable={false}
        style={{
          width: percent(source.dimensions.width / rect.width),
          height: percent(source.dimensions.height / rect.height),
          left: percent(-rect.x / rect.width),
          top: percent(-rect.y / rect.height),
        }}
      />
      <span className="h-oval" />
    </div>
  );
}

const CORNERS: [RectCorner, string][] = [
  ['nw', 'Hoek linksboven verslepen'],
  ['ne', 'Hoek rechtsboven verslepen'],
  ['sw', 'Hoek linksonder verslepen'],
  ['se', 'Hoek rechtsonder verslepen'],
];

type MoveCorner = (
  corner: RectCorner,
  delta: { dx: number; dy: number },
  isKeyboard: boolean,
) => void;

function CornerHandle(props: { corner: RectCorner; label: string; onCorner: MoveCorner }) {
  const { corner, label, onCorner } = props;
  const drag = usePointerDrag((delta) => onCorner(corner, delta, false));
  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEY_STEPS[event.key];
    if (step) {
      event.preventDefault();
      onCorner(corner, step, true);
    }
  };
  return (
    <button
      type="button"
      className={`x-handle x-handle--${corner}`}
      aria-label={label}
      onKeyDown={onKeyDown}
      {...drag}
    />
  );
}

export function PassportFrame({
  source,
  rect,
  onRect,
}: {
  source: PassportPhotoSource;
  rect: TargetCropRect;
  onRect: (rect: TargetCropRect) => void;
}) {
  const { width, height } = source.dimensions;
  const isTraveller = useIsTravellerPhoto();
  const alt = isTraveller ? TRAVELLER_PHOTO_COPY.cropAlt : 'Foto van je paspoort';
  const { stage, onMove, onCorner } = usePassportCropHandlers({
    image: source.dimensions,
    rect,
    onRectChange: onRect,
  });
  const drag = usePointerDrag(onMove);
  return (
    <div
      className="h-frame h-frame--passport is-crop"
      ref={stage}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
      <img className="ph-no-capture" src={source.objectUrl} alt={alt} draggable={false} />
      <div
        className="h-corners"
        style={{
          left: percent(rect.x / width),
          top: percent(rect.y / height),
          width: percent(rect.width / width),
          height: percent(rect.height / height),
        }}
        {...drag}
      >
        {CORNERS.map(([corner, label]) => (
          <CornerHandle key={corner} corner={corner} label={label} onCorner={onCorner} />
        ))}
      </div>
    </div>
  );
}
