'use client';

import { errorText } from '@/lib/booking-amendment/amendment-copy';

import { FieldLabel, TextInput, WizardNotice } from './WizardControls';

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

function actionsFor(currentCode: string | null): Array<{ action: DiscountAction; label: string }> {
  if (!currentCode) {
    return [
      { action: 'keep', label: 'Geen wijziging' },
      { action: 'apply', label: 'Code toepassen' },
    ];
  }
  return [
    { action: 'keep', label: 'Geen wijziging' },
    { action: 'replace', label: 'Code vervangen' },
    { action: 'remove', label: 'Code verwijderen' },
  ];
}

/** Card #646 step 4 — Korting: apply, replace or remove the code; messages come from the preview. */
export default function DiscountStep({
  state,
  currentCode,
  dispatch,
  discountErrors,
}: DiscountStepProps) {
  const { action, code } = state.discount;
  const needsCode = action === 'apply' || action === 'replace';
  const set = (next: DiscountAction, nextCode = code) =>
    dispatch({ type: 'setDiscount', action: next, code: nextCode });
  return (
    <div className="space-y-4" data-testid="amendment-step-discount">
      <p className="text-gray-800">
        <span className="font-medium">Huidige kortingscode:</span> {currentCode ?? 'geen'}
      </p>
      <fieldset className="space-y-1">
        <legend className="sr-only">Kortingscode</legend>
        {actionsFor(currentCode).map((option) => (
          <label key={option.action} className="flex items-center gap-2">
            <input
              type="radio"
              name="amendment-discount"
              checked={action === option.action}
              onChange={() => set(option.action)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      {needsCode && (
        <div>
          <FieldLabel htmlFor="amendment-discount-code">Kortingscode</FieldLabel>
          <TextInput
            id="amendment-discount-code"
            value={code}
            onChange={(event) => set(action, event.target.value)}
          />
        </div>
      )}
      {discountErrors.map((issue) => (
        <WizardNotice key={issue.code} tone="error">
          {errorText(issue)}
        </WizardNotice>
      ))}
    </div>
  );
}
