'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import { localizeRefundMessage, type RefundText } from '@/lib/booking-refund/refund-text';
import { useRefundText } from '@/hooks/useRefundText';

import { WizardButton, WizardNotice } from '../booking-amendment/WizardControls';

import type { RefundModalOutcome } from '@/hooks/useRefundCreditForm';
import type { RefundCreditResult } from '@/lib/booking-refund/refund-credit-response';

function resultLines(result: RefundCreditResult, { translate, locale }: RefundText): string[] {
  const onlineKey = result.refunds_pending ? 'result.onlinePending' : 'result.online';
  const amount = (value: number) => ({ amount: formatEuro(value, locale) });
  return [
    result.online_refunded > 0 ? translate(onlineKey, amount(result.online_refunded)) : '',
    result.cash_refunded > 0 ? translate('result.cash', amount(result.cash_refunded)) : '',
    result.retained > 0 ? translate('result.retained', amount(result.retained)) : '',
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
  const text = useRefundText();
  const { translate } = text;
  const isPartial = outcome.kind === 'partial';
  return (
    <div className="space-y-4" data-testid="refund-credit-result">
      {isPartial ? (
        <WizardNotice tone="error" testId="refund-credit-partial">
          {translate('result.partial', { message: localizeRefundMessage(outcome.message, text) })}
        </WizardNotice>
      ) : (
        <WizardNotice tone="success">{translate('result.processed')}</WizardNotice>
      )}
      {isPartial && (
        <p className="text-sm font-medium text-gray-800">{translate('result.succeeded')}</p>
      )}
      <ul className="list-inside list-disc text-gray-800">
        {resultLines(outcome.result, text).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="flex justify-end">
        <WizardButton variant="primary" onClick={onClose}>
          {translate('result.close')}
        </WizardButton>
      </div>
    </div>
  );
}
