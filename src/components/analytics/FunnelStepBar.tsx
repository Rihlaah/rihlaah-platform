'use client';

import { useEffect, useRef, useState } from 'react';

import type { ReactNode } from 'react';

export interface FunnelStepBarProps {
  label: string;
  countText: string;
  percentage: number;
  percentageText: string;
  icon: ReactNode;
}

type StepContentProps = Omit<FunnelStepBarProps, 'percentage'> & { isOverlay: boolean };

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
      <div className="ml-4 flex-shrink-0 text-right">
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

// One funnel step: a yellow box that fills from the left up to `percentage`. The white copy of the
// text is clipped to the fill, so it is hidden from screen readers (the step is read once).
export default function FunnelStepBar({ percentage, ...content }: FunnelStepBarProps) {
  const { containerRef, containerWidth } = useElementWidth();

  return (
    <div
      ref={containerRef}
      className="relative h-16 w-full overflow-hidden rounded-lg border-2 border-yellow-500 bg-yellow-500/15"
    >
      <div className="absolute inset-0 flex items-center justify-between px-6 text-yellow-600">
        <StepContent {...content} isOverlay={false} />
      </div>

      <div
        className="absolute top-0 left-0 h-full overflow-hidden bg-yellow-500 transition-all duration-500 ease-out"
        style={{ width: `${percentage}%` }}
        aria-hidden="true"
      >
        <div
          className="absolute top-0 left-0 flex h-full items-center justify-between px-6 text-white"
          style={{ width: containerWidth > 0 ? `${containerWidth}px` : '100%' }}
        >
          <StepContent {...content} isOverlay />
        </div>
      </div>
    </div>
  );
}
