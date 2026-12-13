'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';

import { WizardButton, WizardNotice } from '../booking-amendment/WizardControls';

import type { RefundModalOutcome } from '@/hooks/useRefundCreditForm';
import type { RefundCreditResult } from '@/lib/booking-refund/refund-credit-response';

function resultLines(result: RefundCreditResult): string[] {
  const pending = result.refunds_pending ? ' (in behandeling)' : '';
  return [
    result.online_refunded > 0
      ? `Online terugbetaald: ${formatEuro(result.online_refunded)}${pending}`
      : '',
    result.cash_refunded > 0
      ? `Contant / per overboeking geregistreerd: ${formatEuro(result.cash_refunded)}`
      : '',
    result.retained > 0 ? `Ingehouden als wijzigingskosten: ${formatEuro(result.retained)}` : '',
  ].filter(Boolean);
}

/** What the refund did (card #648 §4), also after a partly failed refund. */
export default function RefundCreditResultPanel({
  outcome,
  onClose,
}: {
  outcome: RefundModalOutcome;
  onClose: () => void;
}) {
  const isPartial = outcome.kind === 'partial';
  return (
    <div className="space-y-4" data-testid="refund-credit-result">
      {isPartial ? (
        <WizardNotice tone="error" testId="refund-credit-partial">
          {outcome.message} De terugbetaling is maar gedeeltelijk gelukt; de rest van het tegoed
          staat nog open.
        </WizardNotice>
      ) : (
        <WizardNotice tone="success">De terugbetaling is verwerkt.</WizardNotice>
      )}
      {isPartial && <p className="text-sm font-medium text-gray-800">Dit is wel gelukt:</p>}
      <ul className="list-inside list-disc text-gray-800">
        {resultLines(outcome.result).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="flex justify-end">
        <WizardButton variant="primary" onClick={onClose}>
          Sluiten
        </WizardButton>
      </div>
    </div>
  );
}
