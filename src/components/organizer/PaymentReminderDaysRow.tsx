import { useTranslations } from 'next-intl';

import { paymentReminderDaysOrDefault } from '@/lib/helpers/payment-reminder-days';

interface PaymentReminderDaysRowProps {
  value: number | null | undefined;
  saving: boolean;
  onChange: (delta: number) => void;
}

const STEP_BUTTON_CLASS =
  'flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300';

function StepIcon({ path }: { path: string }) {
  return (
    <svg className="h-[40px] w-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={path} />
    </svg>
  );
}

/** Card #608: the trip's "Betaalherinnering (dagen voor vertrek)" stepper (1–60, default 21). */
export default function PaymentReminderDaysRow({
  value,
  saving,
  onChange,
}: PaymentReminderDaysRowProps) {
  const translate = useTranslations('trips.settings');
  return (
    <div className="flex items-center justify-between">
      <label className="text-lg font-medium text-gray-700">{translate('paymentReminder')}</label>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(-1)}
          className={STEP_BUTTON_CLASS}
          disabled={saving}
          aria-label={translate('decrease', { label: translate('paymentReminderShort') })}
        >
          <StepIcon path="M20 12H4" />
        </button>
        <span className="min-w-[2rem] text-center text-lg font-semibold text-gray-800">
          {paymentReminderDaysOrDefault(value)}
        </span>
        <button
          type="button"
          onClick={() => onChange(1)}
          className={STEP_BUTTON_CLASS}
          disabled={saving}
          aria-label={translate('increase', { label: translate('paymentReminderShort') })}
        >
          <StepIcon path="M12 6v6m0 0v6m0-6h6m-6 0H6" />
        </button>
      </div>
    </div>
  );
}
