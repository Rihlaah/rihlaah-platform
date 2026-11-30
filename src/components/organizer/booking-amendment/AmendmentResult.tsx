'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import { bookingRowPaymentStatusLabel } from '@/lib/utils/payment-labels';

import { WizardButton, WizardNotice } from './WizardControls';

import type { ConfirmedAmendment } from '@/hooks/useBookingAmendmentWizard';

function refundLines(result: ConfirmedAmendment): string[] {
  const choice = result.creditChoice;
  if (result.credit > 0 && choice.type === 'keep') {
    return [`Het tegoed van ${formatEuro(result.credit)} blijft staan.`];
  }
  return [
    choice.online_amount > 0
      ? `Online terugbetaling in gang gezet: ${formatEuro(choice.online_amount)}`
      : '',
    choice.cash_amount > 0
      ? `Contant / per overboeking terug te betalen: ${formatEuro(choice.cash_amount)}`
      : '',
    choice.retained_amount > 0
      ? `Ingehouden als wijzigingskosten: ${formatEuro(choice.retained_amount)}`
      : '',
  ].filter(Boolean);
}

function SentLines({ result }: { result: ConfirmedAmendment }) {
  return (
    <ul className="list-inside list-disc text-gray-700">
      {result.paymentLinkSent && <li>Betaallink verstuurd</li>}
      {result.completionLinkSent && <li>Link om gegevens in te vullen verstuurd</li>}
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
