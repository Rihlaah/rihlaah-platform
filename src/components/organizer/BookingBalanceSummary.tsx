import type { BalanceSummary } from '@/lib/utils/booking-balance-summary';

interface BookingBalanceSummaryProps {
  summary: BalanceSummary;
}

const euroFormatter = new Intl.NumberFormat('nl-NL', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

interface SummaryFigureProps {
  label: string;
  value: string;
  tone?: string;
}

function SummaryFigure({ label, value, tone = 'text-gray-900' }: SummaryFigureProps) {
  return (
    <div className="min-w-0 text-center">
      <div className="mb-1 text-base font-bold text-gray-700">{label}</div>
      <div className={`text-base ${tone}`}>{value}</div>
    </div>
  );
}

function BalanceFigure({ summary }: BookingBalanceSummaryProps) {
  if (summary.credit > 0) {
    return <SummaryFigure label="Tegoed" value={euroFormatter.format(summary.credit)} />;
  }
  const tone = summary.outstanding > 0 ? 'text-red-600' : 'text-gray-900';
  return (
    <SummaryFigure
      label="Openstaand"
      value={euroFormatter.format(summary.outstanding)}
      tone={tone}
    />
  );
}

/** Totaal / Betaald (net) / Teruggestort (only when > 0) / Openstaand or Tegoed. */
export default function BookingBalanceSummary({ summary }: BookingBalanceSummaryProps) {
  return (
    <div className="mx-auto mb-8 flex w-full max-w-full flex-wrap items-center justify-center gap-6 rounded-lg bg-[#fcf0d3] p-4 sm:w-fit sm:gap-20 sm:p-8">
      <SummaryFigure label="Totaal te betalen" value={euroFormatter.format(summary.total)} />
      <SummaryFigure label="Betaald" value={euroFormatter.format(summary.paid)} />
      {summary.refunded > 0 && (
        <SummaryFigure label="Teruggestort" value={euroFormatter.format(summary.refunded)} />
      )}
      <BalanceFigure summary={summary} />
    </div>
  );
}
