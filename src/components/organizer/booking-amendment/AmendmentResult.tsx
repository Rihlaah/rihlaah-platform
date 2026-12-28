'use client';

import { useTranslations } from 'next-intl';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import { bookingRowPaymentStatusKey } from '@/lib/utils/booking-label-keys';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import { WizardButton, WizardNotice } from './WizardControls';

import type { ConfirmedAmendment } from '@/hooks/useBookingAmendmentWizard';
import type { AmendmentRefundSummary } from '@/lib/booking-amendment/amendment-apply-outcome';
import type { AmendmentText } from '@/lib/booking-amendment/amendment-text';

function refundSummaryLines(refund: AmendmentRefundSummary, text: AmendmentText): string[] {
  const { translate, locale } = text;
  const onlineKey = refund.refundsPending ? 'result.refundOnlinePending' : 'result.refundOnline';
  return [
    refund.onlineRefunded > 0
      ? translate(onlineKey, { amount: formatEuro(refund.onlineRefunded, locale) })
      : '',
    refund.cashRefunded > 0
      ? translate('result.refundCash', { amount: formatEuro(refund.cashRefunded, locale) })
      : '',
    refund.retained > 0
      ? translate('result.refundRetained', { amount: formatEuro(refund.retained, locale) })
      : '',
  ].filter(Boolean);
}

function chosenRefundLines(result: ConfirmedAmendment, text: AmendmentText): string[] {
  const choice = result.creditChoice;
  if (result.credit > 0 && choice.type === 'keep') {
    return [
      text.translate('result.creditStays', { amount: formatEuro(result.credit, text.locale) }),
    ];
  }
  return refundSummaryLines(
    {
      onlineRefunded: choice.online_amount,
      cashRefunded: choice.cash_amount,
      retained: choice.retained_amount,
      refundsPending: false,
    },
    text,
  );
}

function refundLines(result: ConfirmedAmendment, text: AmendmentText): string[] {
  return result.refund ? refundSummaryLines(result.refund, text) : chosenRefundLines(result, text);
}

function balanceText(balance: number | null, text: AmendmentText): string | null {
  if (balance === null || balance === 0) {
    return null;
  }
  return balance > 0
    ? text.translate('result.toPay', { amount: formatEuro(balance, text.locale) })
    : text.translate('result.creditOf', { amount: formatEuro(Math.abs(balance), text.locale) });
}

function paymentLinkText(result: ConfirmedAmendment, text: AmendmentText): string {
  return result.paymentLinkAmount === null
    ? text.translate('result.paymentLinkSent')
    : text.translate('result.paymentLinkSentAmount', {
        amount: formatEuro(result.paymentLinkAmount, text.locale),
      });
}

function SentLines({ result }: { result: ConfirmedAmendment }) {
  const text = useAmendmentText();
  const { translate } = text;
  return (
    <ul className="list-inside list-disc text-gray-700">
      {result.paymentLinkSent && <li>{paymentLinkText(result, text)}</li>}
      {result.completionLinkSent && <li>{translate('result.completionLinkSent')}</li>}
      {result.mailSent ? (
        <li>{translate('result.mailSent')}</li>
      ) : (
        <li>{translate('result.noMail')}</li>
      )}
    </ul>
  );
}

/** Card #646 §10: the outcome after "Bevestigen". */
export default function AmendmentResult({
  result,
  onClose,
}: {
  result: ConfirmedAmendment;
  onClose: () => void;
}) {
  const text = useAmendmentText();
  const { translate } = text;
  return (
    <div className="space-y-4" data-testid="amendment-result">
      <WizardNotice tone="success">{translate('result.confirmed')}</WizardNotice>
      <ResultTotals result={result} />
      {refundLines(result, text).map((line) => (
        <p key={line} className="text-gray-800">
          {line}
        </p>
      ))}
      <SentLines result={result} />
      <div className="flex justify-end">
        <WizardButton variant="primary" onClick={onClose}>
          {translate('result.close')}
        </WizardButton>
      </div>
    </div>
  );
}

function ResultTotals({ result }: { result: ConfirmedAmendment }) {
  const text = useAmendmentText();
  const { translate, locale } = text;
  const translateBookings = useTranslations('bookings');
  const total = result.newTotal ?? result.previewTotal;
  const balance = balanceText(result.balance, text);
  return (
    <dl className="space-y-1">
      <div className="flex justify-between">
        <dt className="text-gray-700">{translate('overview.newTotal')}</dt>
        <dd className="font-semibold" data-testid="amendment-result-total">
          <bdi>{formatEuro(total, locale)}</bdi>
        </dd>
      </div>
      {balance && (
        <div className="flex justify-between">
          <dt className="text-gray-700">{translate('overview.outstanding')}</dt>
          <dd data-testid="amendment-result-balance">
            <bdi>{balance}</bdi>
          </dd>
        </div>
      )}
      {result.paymentStatus && (
        <div className="flex justify-between">
          <dt className="text-gray-700">{translate('result.paymentStatus')}</dt>
          <dd data-testid="amendment-result-status">
            {translateBookings(bookingRowPaymentStatusKey(result.paymentStatus))}
          </dd>
        </div>
      )}
    </dl>
  );
}
