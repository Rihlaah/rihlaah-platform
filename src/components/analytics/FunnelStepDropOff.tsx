import { ArrowDown } from 'lucide-react';

export const HIGH_DROP_OFF_THRESHOLD_PERCENT = 5;

interface FunnelStepDropOffProps {
  dropPercent: number;
  dropText: string;
}

// The drop between two funnel steps: red above the threshold, grey below, invisible at 0.
export default function FunnelStepDropOff({ dropPercent, dropText }: FunnelStepDropOffProps) {
  const hasHighDropOff = dropPercent > HIGH_DROP_OFF_THRESHOLD_PERCENT;

  const arrowColorClass = hasHighDropOff ? 'text-red-500' : 'text-gray-400';
  const labelColorClass = hasHighDropOff ? 'text-red-500' : 'text-gray-500';
  const visibilityClass = dropPercent > 0 ? 'visible' : 'invisible';

  return (
    <div className="z-10 flex flex-col items-center justify-center py-4">
      <ArrowDown className={`h-4 w-4 ${arrowColorClass}`} aria-hidden="true" />
      <span className={`mt-2 text-base font-bold ${labelColorClass} ${visibilityClass}`}>
        {dropText}
      </span>
    </div>
  );
}
