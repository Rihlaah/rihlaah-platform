'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import { bookingRowPaymentStatusLabel } from '@/lib/utils/payment-labels';

import { WizardButton, WizardNotice } from './WizardControls';

import type { ConfirmedAmendment } from '@/hooks/useBookingAmendmentWizard';
import type { AmendmentRefundSummary } from '@/lib/booking-amendment/amendment-apply-outcome';

function pendingSuffix(pending: boolean): string {
  return pending ? ' (in behandeling)' : '';
}

function refundSummaryLines(refund: AmendmentRefundSummary): string[] {
  return [
    refund.onlineRefunded > 0
      ? `Online terugbetaald: ${formatEuro(refund.onlineRefunded)}${pendingSuffix(refund.refundsPending)}`
      : '',
    refund.cashRefunded > 0
      ? `Contant / per overboeking terugbetaald: ${formatEuro(refund.cashRefunded)}`
      : '',
    refund.retained > 0 ? `Ingehouden als wijzigingskosten: ${formatEuro(refund.retained)}` : '',
  ].filter(Boolean);
}

function chosenRefundLines(result: ConfirmedAmendment): string[] {
  const choice = result.creditChoice;
  if (result.credit > 0 && choice.type === 'keep') {
    return [`Het tegoed van ${formatEuro(result.credit)} blijft staan.`];
  }
  return refundSummaryLines({
    onlineRefunded: choice.online_amount,
    cashRefunded: choice.cash_amount,
    retained: choice.retained_amount,
    refundsPending: false,
  });
}

function refundLines(result: ConfirmedAmendment): string[] {
  return result.refund ? refundSummaryLines(result.refund) : chosenRefundLines(result);
}

function balanceText(balance: number | null): string | null {
  if (balance === null || balance === 0) {
    return null;
  }
  return balance > 0
    ? `Nog te betalen ${formatEuro(balance)}`
    : `Tegoed ${formatEuro(Math.abs(balance))}`;
}

function paymentLinkText(result: ConfirmedAmendment): string {
  return result.paymentLinkAmount === null
    ? 'Betaallink verstuurd'
    : `Betaallink verstuurd (${formatEuro(result.paymentLinkAmount)})`;
}

function SentLines({ result }: { result: ConfirmedAmendment }) {
  return (
    <ul className="list-inside list-disc text-gray-700">
      {result.paymentLinkSent && <li>{paymentLinkText(result)}</li>}
      {result.completionLinkSent && <li>Invullink verstuurd</li>}
      {result.mailSent ? <li>Mail verstuurd</li> : <li>Er is geen mail verstuurd</li>}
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
  const total = result.newTotal ?? result.previewTotal;
  const balance = balanceText(result.balance);
  return (
    <div className="space-y-4" data-testid="amendment-result">
      <WizardNotice tone="success">De wijziging is bevestigd.</WizardNotice>
      <dl className="space-y-1">
        <div className="flex justify-between">
          <dt className="text-gray-700">Nieuw totaal</dt>
          <dd className="font-semibold" data-testid="amendment-result-total">
            {formatEuro(total)}
          </dd>
        </div>
        {balance && (
          <div className="flex justify-between">
            <dt className="text-gray-700">Openstaand</dt>
            <dd data-testid="amendment-result-balance">{balance}</dd>
          </div>
        )}
        {result.paymentStatus && (
          <div className="flex justify-between">
            <dt className="text-gray-700">Betaalstatus</dt>
            <dd data-testid="amendment-result-status">
              {bookingRowPaymentStatusLabel(result.paymentStatus)}
            </dd>
          </div>
        )}
      </dl>
      {refundLines(result).map((line) => (
        <p key={line} className="text-gray-800">
          {line}
        </p>
      ))}
      <SentLines result={result} />
      <div className="flex justify-end">
        <WizardButton variant="primary" onClick={onClose}>
          Sluiten
        </WizardButton>
      </div>
    </div>
  );
}
