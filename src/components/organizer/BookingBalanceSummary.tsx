'use client';

import { useTranslations } from 'next-intl';

import { formatCurrency } from '@/lib/i18n/format';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { BalanceSummary } from '@/lib/utils/booking-balance-summary';

interface BookingBalanceSummaryProps {
  summary: BalanceSummary;
}

interface SummaryFigureProps {
  label: string;
  value: string;
  tone?: string;
}

function SummaryFigure({ label, value, tone = 'text-gray-900' }: SummaryFigureProps) {
  return (
    <div className="min-w-0 text-center">
      <div className="mb-1 text-base font-bold text-gray-700">{label}</div>
      <div className={`text-base ${tone}`}>
        <bdi>{value}</bdi>
      </div>
    </div>
  );
}

function BalanceFigure({ summary }: BookingBalanceSummaryProps) {
  const translate = useTranslations('bookings.balance');
  const locale = useAppLocale();
  if (summary.credit > 0) {
    return (
      <SummaryFigure label={translate('credit')} value={formatCurrency(summary.credit, locale)} />
    );
  }
  const tone = summary.outstanding > 0 ? 'text-red-600' : 'text-gray-900';
  return (
    <SummaryFigure
      label={translate('outstanding')}
      value={formatCurrency(summary.outstanding, locale)}
      tone={tone}
    />
  );
}

/** Totaal / Betaald (net) / Teruggestort (only when > 0) / Openstaand or Tegoed. */
export default function BookingBalanceSummary({ summary }: BookingBalanceSummaryProps) {
  const translate = useTranslations('bookings.balance');
  const locale = useAppLocale();
  return (
    <div className="mx-auto mb-8 flex w-full max-w-full flex-wrap items-center justify-center gap-6 rounded-lg bg-[#fcf0d3] p-4 sm:w-fit sm:gap-20 sm:p-8">
      <SummaryFigure label={translate('total')} value={formatCurrency(summary.total, locale)} />
      <SummaryFigure label={translate('paid')} value={formatCurrency(summary.paid, locale)} />
      {summary.refunded > 0 && (
        <SummaryFigure
          label={translate('refunded')}
          value={formatCurrency(summary.refunded, locale)}
        />
      )}
      <BalanceFigure summary={summary} />
    </div>
  );
}
