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
import { useAmendmentText } from '@/hooks/useAmendmentText';

import RefundSplitFields from './RefundSplitFields';
import { WizardNotice } from './WizardControls';

import type { CreditForm, CreditType } from '@/lib/booking-amendment/amendment-wizard-state';

interface CreditChoiceProps {
  form: CreditForm;
  context: CreditContext;
  problem: string | null;
  onChange: (form: CreditForm) => void;
}

const OPTION_TYPES: CreditType[] = ['full', 'partial', 'none', 'keep'];

function stillToSplit(form: CreditForm, credit: number): number | null {
  const online = parseEuroInput(form.online);
  const cash = parseEuroInput(form.cash);
  if (online === null || cash === null) {
    return null;
  }
  return fromCents(toCents(credit) - toCents(online) - toCents(cash));
}

function SplitSummary({ form, context }: Pick<CreditChoiceProps, 'form' | 'context'>) {
  const { translate, locale } = useAmendmentText();
  if (form.type === 'partial') {
    const retained = Math.max(retainedAmount(form, context.credit), 0);
    return (
      <p className="text-sm text-gray-700" data-testid="amendment-retained">
        {translate('credit.retained', { amount: formatEuro(retained, locale) })}
      </p>
    );
  }
  const left = stillToSplit(form, context.credit);
  return left === null ? null : (
    <p className="text-sm text-gray-700">
      {translate('credit.stillToSplit', { amount: formatEuro(left, locale) })}
    </p>
  );
}

function OptionHint({ type, credit }: { type: CreditType; credit: number }) {
  const { translate, locale } = useAmendmentText();
  if (type === 'none') {
    return (
      <span className="text-sm text-gray-600">
        {' '}
        — {translate('credit.hintNone', { amount: formatEuro(credit, locale) })}
      </span>
    );
  }
  if (type === 'keep') {
    return <span className="text-sm text-gray-600"> — {translate('credit.hintKeep')}</span>;
  }
  return null;
}

/** Card #646 §8: what happens with a credit after the change (B19). */
export default function CreditChoice({ form, context, problem, onChange }: CreditChoiceProps) {
  const { translate, locale } = useAmendmentText();
  const showSplit = form.type === 'full' || form.type === 'partial';
  return (
    <fieldset
      className="space-y-3 rounded-lg border border-gray-200 p-4"
      data-testid="amendment-credit-choice"
    >
      <legend className="px-1 font-medium text-gray-900">
        {translate('credit.heading', { amount: formatEuro(context.credit, locale) })}
      </legend>
      {OPTION_TYPES.map((type) => (
        <label key={type} className="flex items-center gap-2">
          <input
            type="radio"
            name="amendment-credit"
            checked={form.type === type}
            onChange={() => onChange(defaultCreditForm(type, context))}
          />
          {translate(`credit.${type}`)}
          <OptionHint type={type} credit={context.credit} />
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
