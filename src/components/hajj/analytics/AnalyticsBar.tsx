interface AnalyticsBarProps {
  label: string;
  /** The number as text, always shown next to the bar. */
  valueText: string;
  /** Whole percent of the bar's scale. */
  percent: number;
}

// Card #687: one horizontal bar. The bar is decoration; the label and the number are the content.
export default function AnalyticsBar({ label, valueText, percent }: AnalyticsBarProps) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-base">
        <span className="min-w-0 font-medium break-words text-gray-900">{label}</span>
        <span className="shrink-0 text-gray-700 tabular-nums">{valueText}</span>
      </div>
      <div aria-hidden="true" className="mt-1 h-3 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className="h-full rounded-full bg-yellow-500"
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </div>
    </div>
  );
}
