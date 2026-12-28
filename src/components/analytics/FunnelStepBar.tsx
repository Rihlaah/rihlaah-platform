'use client';

import { useEffect, useRef, useState } from 'react';

import type { ReactNode } from 'react';

export interface FunnelStepBarProps {
  label: string;
  countText: string;
  percentage: number;
  percentageText: string;
  icon: ReactNode;
  /** `step` (h-16) for funnel steps, `stat` (h-14) for the smaller statistic rows. */
  size?: 'step' | 'stat';
  /** Optional darker band inside the fill, as a percentage of the whole bar (at most `percentage`). */
  innerPercentage?: number;
}

const HEIGHT_CLASS = { step: 'h-16', stat: 'h-14' } as const;

type StepContentProps = Omit<FunnelStepBarProps, 'percentage' | 'size' | 'innerPercentage'> & {
  isOverlay: boolean;
};

function StepContent({ label, countText, percentageText, icon, isOverlay }: StepContentProps) {
  const iconClass = isOverlay ? 'text-white opacity-90' : 'text-yellow-500';
  const countClass = isOverlay ? 'opacity-90' : 'opacity-80';
  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className={`flex-shrink-0 ${iconClass}`}>{icon}</div>
        <div className="min-w-0">
          <div className="truncate text-base font-semibold">{label}</div>
          <div className={`text-base ${countClass}`}>{countText}</div>
        </div>
      </div>
      <div className="ms-4 flex-shrink-0 text-end">
        <div className="text-xl font-bold">{percentageText}</div>
      </div>
    </>
  );
}

function useElementWidth() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.offsetWidth);
      }
    };

    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  return { containerRef, containerWidth };
}

function CompletedBand({
  percentage,
  innerPercentage,
}: {
  percentage: number;
  innerPercentage: number;
}) {
  const shareOfFill = percentage > 0 ? Math.min(100, (innerPercentage / percentage) * 100) : 0;
  return (
    <div
      className="absolute start-0 top-0 h-full bg-yellow-700 transition-all duration-500 ease-out"
      style={{ width: `${shareOfFill}%` }}
    />
  );
}

// One funnel step: a yellow box that fills from the left up to `percentage`. The white copy of the
// text is clipped to the fill, so it is hidden from screen readers (the step is read once).
export default function FunnelStepBar({
  percentage,
  size = 'step',
  innerPercentage,
  ...content
}: FunnelStepBarProps) {
  const { containerRef, containerWidth } = useElementWidth();

  return (
    <div
      ref={containerRef}
      className={`relative ${HEIGHT_CLASS[size]} w-full overflow-hidden rounded-lg border-2 border-yellow-500 bg-yellow-500/15`}
    >
      <div className="absolute inset-0 flex items-center justify-between px-6 text-yellow-600">
        <StepContent {...content} isOverlay={false} />
      </div>

      <div
        className="absolute start-0 top-0 h-full overflow-hidden bg-yellow-500 transition-all duration-500 ease-out"
        style={{ width: `${percentage}%` }}
        aria-hidden="true"
      >
        {innerPercentage !== undefined && (
          <CompletedBand percentage={percentage} innerPercentage={innerPercentage} />
        )}
        <div
          className="absolute start-0 top-0 flex h-full items-center justify-between px-6 text-white"
          style={{ width: containerWidth > 0 ? `${containerWidth}px` : '100%' }}
        >
          <StepContent {...content} isOverlay />
        </div>
      </div>
    </div>
  );
}
