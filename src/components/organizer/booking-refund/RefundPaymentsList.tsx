'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import { settledPaymentsOf } from '@/lib/booking-refund/refund-status';
import { formatPaymentProvider } from '@/lib/utils/payment-provider-display-label';
import { useRefundText } from '@/hooks/useRefundText';

import type { RefundPaymentRow } from '@/lib/booking-refund/refund-types';

function amountOf(value: number | string | null | undefined): number | null {
  const amount = Number(value);
  return value === null || value === undefined || !Number.isFinite(amount) ? null : amount;
}

function RefundedFromPayment({ payment }: { payment: RefundPaymentRow }) {
  const { translate, locale } = useRefundText();
  const refunded = amountOf(payment.refunded_amount);
  return refunded === null ? null : (
    <span className="text-gray-600">
      {' '}
      — {translate('alreadyRefunded', { amount: formatEuro(Math.abs(refunded), locale) })}
    </span>
  );
}

/** The payments of the booking with what was already refunded from each (card #648 §2). */
export default function RefundPaymentsList({ payments }: { payments: RefundPaymentRow[] }) {
  const { translate, locale } = useRefundText();
  const settled = settledPaymentsOf(payments);
  if (settled.length === 0) {
    return null;
  }
  return (
    <div data-testid="refund-payments">
      <p className="mb-1 text-sm font-medium text-gray-700">{translate('payments')}</p>
      <ul className="space-y-1 text-sm text-gray-800">
        {settled.map((payment) => (
          <li key={payment.id} data-testid={`refund-payment-${payment.id}`}>
            {translate('paymentLine', {
              provider: formatPaymentProvider(payment.payment_provider),
              amount: formatEuro(Number(payment.amount), locale),
            })}
            <RefundedFromPayment payment={payment} />
          </li>
        ))}
      </ul>
    </div>
  );
}
