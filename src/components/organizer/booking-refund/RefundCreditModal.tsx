'use client';

import { useId } from 'react';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import {
  amountLeftToSplit,
  type RefundCreditContext,
  type RefundCreditForm,
} from '@/lib/booking-refund/refund-credit-form';
import StandardModal from '@/components/modals/StandardModal';
import { type RefundCreditFormState, useRefundCreditForm } from '@/hooks/useRefundCreditForm';

import RefundSplitFields from '../booking-amendment/RefundSplitFields';
import {
  FieldLabel,
  TextInput,
  WizardButton,
  WizardNotice,
} from '../booking-amendment/WizardControls';
import RefundCreditResultPanel from './RefundCreditResultPanel';
import RefundPaymentsList from './RefundPaymentsList';

import type { RefundPaymentRow } from '@/lib/booking-refund/refund-types';

interface RefundCreditModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  context: RefundCreditContext;
  payments: RefundPaymentRow[];
  initialForm?: RefundCreditForm;
}

function RetainedField({ state }: { state: RefundCreditFormState }) {
  const id = useId();
  return (
    <div>
      <FieldLabel htmlFor={id}>Inhouden als wijzigingskosten (€)</FieldLabel>
      <TextInput
        id={id}
        inputMode="decimal"
        value={state.form.retained}
        placeholder="0"
        onChange={(event) => state.setForm({ ...state.form, retained: event.target.value })}
      />
    </div>
  );
}

function FormBody({
  state,
  context,
  payments,
}: Pick<RefundCreditModalProps, 'context' | 'payments'> & { state: RefundCreditFormState }) {
  const left = amountLeftToSplit(state.form, context.credit);
  return (
    <div className="space-y-4" data-testid="refund-credit-form">
      <p className="font-medium text-gray-900" data-testid="refund-credit-amount">
        Tegoed: {formatEuro(context.credit)}
      </p>
      <RefundPaymentsList payments={payments} />
      <RefundSplitFields
        value={{ online: state.form.online, cash: state.form.cash }}
        onChange={(split) => state.setForm({ ...state.form, ...split })}
        maxOnline={context.maxOnline}
      />
      <RetainedField state={state} />
      {left !== null && (
        <p className="text-sm text-gray-700" data-testid="refund-credit-left">
          Nog te verdelen: {formatEuro(left)}
        </p>
      )}
      {state.problem && (
        <WizardNotice tone="error" testId="refund-credit-problem">
          {state.problem}
        </WizardNotice>
      )}
      {state.errorText && (
        <WizardNotice tone="error" testId="refund-credit-error">
          {state.errorText}
        </WizardNotice>
      )}
    </div>
  );
}

function FormFooter({ state, onClose }: { state: RefundCreditFormState; onClose: () => void }) {
  return (
    <div className="mt-6 flex justify-between gap-3 border-t pt-4">
      <WizardButton onClick={onClose}>Annuleren</WizardButton>
      <WizardButton
        variant="primary"
        data-testid="refund-credit-confirm"
        disabled={!state.canConfirm}
        onClick={state.confirm}
      >
        {state.isSubmitting ? 'Bezig…' : 'Bevestigen'}
      </WizardButton>
    </div>
  );
}

function ModalContent(props: Omit<RefundCreditModalProps, 'isOpen'>) {
  const state = useRefundCreditForm({
    bookingId: props.bookingId,
    context: props.context,
    initialForm: props.initialForm,
  });
  if (state.outcome) {
    return <RefundCreditResultPanel outcome={state.outcome} onClose={props.onClose} />;
  }
  return (
    <>
      <FormBody state={state} context={props.context} payments={props.payments} />
      <FormFooter state={state} onClose={props.onClose} />
    </>
  );
}

/** Card #648 §2: refund (part of) the credit online, in cash, or keep it as amendment fee. */
export default function RefundCreditModal({ isOpen, ...content }: RefundCreditModalProps) {
  return (
    <StandardModal
      isOpen={isOpen}
      title="Tegoed terugbetalen"
      onClose={content.onClose}
      showCloseButton={false}
      maxWidth="2xl"
    >
      <div data-testid="refund-credit-modal">
        <ModalContent {...content} />
      </div>
    </StandardModal>
  );
}
