'use client';

import {
  type CreditContext,
  defaultCreditForm,
  retainedAmount,
} from '@/lib/booking-amendment/amendment-credit-form';
import {
  formatEuro,
  fromCents,
  parseEuroInput,
  toCents,
} from '@/lib/booking-amendment/amendment-money-input';

import RefundSplitFields from './RefundSplitFields';
import { WizardNotice } from './WizardControls';

import type { CreditForm, CreditType } from '@/lib/booking-amendment/amendment-wizard-state';

interface CreditChoiceProps {
  form: CreditForm;
  context: CreditContext;
  problem: string | null;
  onChange: (form: CreditForm) => void;
}

const OPTIONS: Array<{ type: CreditType; label: string }> = [
  { type: 'full', label: 'Volledig terugbetalen' },
  { type: 'partial', label: 'Deels terugbetalen' },
  { type: 'none', label: 'Niet terugbetalen' },
  { type: 'keep', label: 'Tegoed laten staan' },
];

function stillToSplit(form: CreditForm, credit: number): number | null {
  const online = parseEuroInput(form.online);
  const cash = parseEuroInput(form.cash);
  if (online === null || cash === null) {
    return null;
  }
  return fromCents(toCents(credit) - toCents(online) - toCents(cash));
}

function SplitSummary({ form, context }: Pick<CreditChoiceProps, 'form' | 'context'>) {
  if (form.type === 'partial') {
    return (
      <p className="text-sm text-gray-700" data-testid="amendment-retained">
        Wijzigingskosten (ingehouden):{' '}
        {formatEuro(Math.max(retainedAmount(form, context.credit), 0))}
      </p>
    );
  }
  const left = stillToSplit(form, context.credit);
  return left === null ? null : (
    <p className="text-sm text-gray-700">Nog te verdelen: {formatEuro(left)}</p>
  );
}

function OptionHint({ type, credit }: { type: CreditType; credit: number }) {
  if (type === 'none') {
    return (
      <span className="text-sm text-gray-600"> — {formatEuro(credit)} wordt wijzigingskosten</span>
    );
  }
  if (type === 'keep') {
    return (
      <span className="text-sm text-gray-600">
        {' '}
        — de boeking houdt een tegoed (later terug te betalen)
      </span>
    );
  }
  return null;
}

/** Card #646 §8: what happens with a credit after the change (B19). */
export default function CreditChoice({ form, context, problem, onChange }: CreditChoiceProps) {
  const showSplit = form.type === 'full' || form.type === 'partial';
  return (
    <fieldset
      className="space-y-3 rounded-lg border border-gray-200 p-4"
      data-testid="amendment-credit-choice"
    >
      <legend className="px-1 font-medium text-gray-900">
        Tegoed: {formatEuro(context.credit)}
      </legend>
      {OPTIONS.map((option) => (
        <label key={option.type} className="flex items-center gap-2">
          <input
            type="radio"
            name="amendment-credit"
            checked={form.type === option.type}
            onChange={() => onChange(defaultCreditForm(option.type, context))}
          />
          {option.label}
          <OptionHint type={option.type} credit={context.credit} />
        </label>
      ))}
      {showSplit && (
        <>
          <RefundSplitFields
            value={{ online: form.online, cash: form.cash }}
            onChange={(split) => onChange({ ...form, ...split })}
            maxOnline={context.maxOnline}
          />
          <SplitSummary form={form} context={context} />
        </>
      )}
      {problem && <WizardNotice tone="error">{problem}</WizardNotice>}
    </fieldset>
  );
}
