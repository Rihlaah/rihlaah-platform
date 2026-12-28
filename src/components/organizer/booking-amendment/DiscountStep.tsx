'use client';

import { errorText } from '@/lib/booking-amendment/amendment-copy';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import { FieldLabel, TextInput, WizardNotice } from './WizardControls';

import type { AmendmentText } from '@/lib/booking-amendment/amendment-text';
import type {
  DiscountAction,
  WizardAction,
  WizardState,
} from '@/lib/booking-amendment/amendment-wizard-state';
import type { AmendmentIssue } from '@/lib/services/booking/amendment/amendment-types';
import type { Dispatch } from 'react';

interface DiscountStepProps {
  state: WizardState;
  currentCode: string | null;
  dispatch: Dispatch<WizardAction>;
  /** DISCOUNT_* errors from the preview of the current choice. */
  discountErrors: AmendmentIssue[];
}

function actionsFor(
  currentCode: string | null,
  translate: AmendmentText['translate'],
): Array<{ action: DiscountAction; label: string }> {
  const keep = { action: 'keep' as const, label: translate('discountStep.keep') };
  if (!currentCode) {
    return [keep, { action: 'apply', label: translate('discountStep.apply') }];
  }
  return [
    keep,
    { action: 'replace', label: translate('discountStep.replace') },
    { action: 'remove', label: translate('discountStep.remove') },
  ];
}

function DiscountActions(props: {
  currentCode: string | null;
  action: DiscountAction;
  onSelect: (action: DiscountAction) => void;
}) {
  const { translate } = useAmendmentText();
  return (
    <fieldset className="space-y-1">
      <legend className="sr-only">{translate('discountStep.code')}</legend>
      {actionsFor(props.currentCode, translate).map((option) => (
        <label key={option.action} className="flex items-center gap-2">
          <input
            type="radio"
            name="amendment-discount"
            checked={props.action === option.action}
            onChange={() => props.onSelect(option.action)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

/** Card #646 step 4 — Korting: apply, replace or remove the code; messages come from the preview. */
export default function DiscountStep({
  state,
  currentCode,
  dispatch,
  discountErrors,
}: DiscountStepProps) {
  const text = useAmendmentText();
  const { translate } = text;
  const { action, code } = state.discount;
  const needsCode = action === 'apply' || action === 'replace';
  const set = (next: DiscountAction, nextCode = code) =>
    dispatch({ type: 'setDiscount', action: next, code: nextCode });
  return (
    <div className="space-y-4" data-testid="amendment-step-discount">
      <p className="text-gray-800">
        <span className="font-medium">{translate('discountStep.currentCode')}</span>{' '}
        {currentCode ? <bdi>{currentCode}</bdi> : translate('discountStep.none')}
      </p>
      <DiscountActions currentCode={currentCode} action={action} onSelect={set} />
      {needsCode && (
        <div>
          <FieldLabel htmlFor="amendment-discount-code">
            {translate('discountStep.code')}
          </FieldLabel>
          <TextInput
            id="amendment-discount-code"
            value={code}
            onChange={(event) => set(action, event.target.value)}
          />
        </div>
      )}
      {discountErrors.map((issue) => (
        <WizardNotice key={issue.code} tone="error">
          {errorText(issue, text)}
        </WizardNotice>
      ))}
    </div>
  );
}
