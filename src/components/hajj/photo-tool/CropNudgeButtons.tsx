'use client';

import { SECONDARY_BUTTON } from '@/lib/hajj-photo/photo-tool-classes';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import type { NudgeDirection } from '@/lib/passport-photo/target-crop-geometry';

interface CropNudgeButtonsProps {
  onMove: (direction: NudgeDirection) => void;
  onZoom: (direction: 'in' | 'out') => void;
}

const ARROWS: Array<{ direction: NudgeDirection; symbol: string; labelKey: string; area: string }> =
  [
    {
      direction: 'up',
      symbol: '↑',
      labelKey: 'photo.crop.moveUp',
      area: 'col-start-2 row-start-1',
    },
    {
      direction: 'left',
      symbol: '←',
      labelKey: 'photo.crop.moveLeft',
      area: 'col-start-1 row-start-2',
    },
    {
      direction: 'right',
      symbol: '→',
      labelKey: 'photo.crop.moveRight',
      area: 'col-start-3 row-start-2',
    },
    {
      direction: 'down',
      symbol: '↓',
      labelKey: 'photo.crop.moveDown',
      area: 'col-start-2 row-start-3',
    },
  ];

export default function CropNudgeButtons({ onMove, onZoom }: CropNudgeButtonsProps) {
  const copy = useHajjCopy();
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <div className="flex gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={() => onZoom('out')}>
          {copy('photo.crop.zoomOut')}
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={() => onZoom('in')}>
          {copy('photo.crop.zoomIn')}
        </button>
      </div>
      {/* The arrows move the photo to the left or right of the screen: the pad keeps that layout in a right-to-left page. */}
      <div
        dir="ltr"
        className="grid grid-cols-3 grid-rows-3 gap-1"
        role="group"
        aria-label={copy('photo.crop.moveGroup')}
      >
        {ARROWS.map((arrow) => (
          <button
            key={arrow.direction}
            type="button"
            aria-label={copy(arrow.labelKey)}
            className={`${SECONDARY_BUTTON} ${arrow.area} !px-0`}
            onClick={() => onMove(arrow.direction)}
          >
            {arrow.symbol}
          </button>
        ))}
      </div>
    </div>
  );
}
