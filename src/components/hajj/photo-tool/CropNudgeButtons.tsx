import { SECONDARY_BUTTON } from '@/lib/hajj-photo/photo-tool-classes';

import type { NudgeDirection } from '@/lib/passport-photo/target-crop-geometry';

interface CropNudgeButtonsProps {
  onMove: (direction: NudgeDirection) => void;
  onZoom: (direction: 'in' | 'out') => void;
}

const ARROWS: Array<{ direction: NudgeDirection; symbol: string; label: string; area: string }> = [
  { direction: 'up', symbol: '↑', label: 'Foto omhoog', area: 'col-start-2 row-start-1' },
  { direction: 'left', symbol: '←', label: 'Foto naar links', area: 'col-start-1 row-start-2' },
  { direction: 'right', symbol: '→', label: 'Foto naar rechts', area: 'col-start-3 row-start-2' },
  { direction: 'down', symbol: '↓', label: 'Foto omlaag', area: 'col-start-2 row-start-3' },
];

export default function CropNudgeButtons({ onMove, onZoom }: CropNudgeButtonsProps) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <div className="flex gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={() => onZoom('out')}>
          Kleiner
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={() => onZoom('in')}>
          Groter
        </button>
      </div>
      <div
        className="grid grid-cols-3 grid-rows-3 gap-1"
        role="group"
        aria-label="Foto verplaatsen"
      >
        {ARROWS.map((arrow) => (
          <button
            key={arrow.direction}
            type="button"
            aria-label={arrow.label}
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
