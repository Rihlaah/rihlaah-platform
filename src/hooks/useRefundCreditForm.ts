'use client';

import { useRef, useState } from 'react';

import {
  buildRefundCreditRequest,
  canConfirmRefund,
  EMPTY_REFUND_FORM,
  isFormUntouched,
  type RefundCreditContext,
  type RefundCreditForm,
  refundCreditProblem,
} from '@/lib/booking-refund/refund-credit-form';
import { DUTCH_REFUND_TEXT } from '@/lib/booking-refund/refund-text';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import { REFUND_UNREACHABLE_TEXT, useRefundCredit } from './queries/useBookingRefundCredit';
import { useRefundText } from './useRefundText';

import type {
  RefundCreditOutcome,
  RefundCreditRequest,
} from '@/lib/booking-refund/refund-credit-response';

export type RefundModalOutcome = Exclude<RefundCreditOutcome, { kind: 'unreachable' | 'refused' }>;

export interface RefundCreditFormState {
  form: RefundCreditForm;
  setForm: (form: RefundCreditForm) => void;
  /** The context with the server's online maximum applied when it is lower than the page's. */
  context: RefundCreditContext;
  problem: string | null;
  canConfirm: boolean;
  isSubmitting: boolean;
  /** A refusal or connection error of the last confirm. */
  errorText: string | null;
  /** The answer once the refund went through (fully or partially). */
  outcome: RefundModalOutcome | null;
  confirm: () => void;
}

interface FormOptions {
  bookingId: string;
  context: RefundCreditContext;
  initialForm?: RefundCreditForm;
}

const NO_ORGANIZATION_TEXT = DUTCH_REFUND_TEXT.translate('messages.noOrganization');

/** The idempotency key of one confirm: reused only while the same body is retried after a network error. */
function useRequestId() {
  const pending = useRef<{ key: string; id: string } | null>(null);
  return {
    idFor(key: string): string {
      if (pending.current?.key !== key) {
        pending.current = { key, id: crypto.randomUUID() };
      }
      return pending.current.id;
    },
    forget() {
      pending.current = null;
    },
  };
}

function useSendRefund(handlers: {
  onError: (text: string) => void;
  onRefundableOnline: (amount: number) => void;
  onDone: (outcome: RefundModalOutcome) => void;
  forgetRequest: () => void;
}) {
  const refund = useRefundCredit();
  const send = (request: RefundCreditRequest) => {
    refund.mutate(request, {
      onSuccess: (answer) => {
        if (answer.kind === 'unreachable') {
          handlers.onError(REFUND_UNREACHABLE_TEXT);
          return;
        }
        handlers.forgetRequest();
        if (answer.kind === 'refused') {
          if (answer.refundableOnline !== null) {
            handlers.onRefundableOnline(answer.refundableOnline);
          }
          handlers.onError(answer.message);
          return;
        }
        handlers.onDone(answer);
      },
    });
  };
  return { send, isPending: refund.isPending };
}

function withServerMaximum(
  context: RefundCreditContext,
  serverMaxOnline: number | null,
): RefundCreditContext {
  if (serverMaxOnline === null) {
    return context;
  }
  const maxOnline =
    context.maxOnline === null ? serverMaxOnline : Math.min(context.maxOnline, serverMaxOnline);
  return { ...context, maxOnline };
}

/** State and confirm of the "Terugbetalen" modal (card #648). */
export function useRefundCreditForm({
  bookingId,
  context,
  initialForm = EMPTY_REFUND_FORM,
}: FormOptions): RefundCreditFormState {
  const [form, setFormState] = useState<RefundCreditForm>(initialForm);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<RefundModalOutcome | null>(null);
  const [serverMaxOnline, setServerMaxOnline] = useState<number | null>(null);
  const text = useRefundText();
  const requestId = useRequestId();
  const effectiveContext = withServerMaximum(context, serverMaxOnline);
  const sender = useSendRefund({
    onError: setErrorText,
    onRefundableOnline: setServerMaxOnline,
    onDone: setOutcome,
    forgetRequest: requestId.forget,
  });

  const confirm = () => {
    const organizationId = getCurrentOrganizationId();
    if (!organizationId) {
      setErrorText(NO_ORGANIZATION_TEXT);
      return;
    }
    const base = { booking_id: bookingId, organization_id: organizationId };
    const request = buildRefundCreditRequest(form, base, requestId.idFor(JSON.stringify(form)));
    if (request) {
      setErrorText(null);
      sender.send(request);
    }
  };

  return {
    form,
    setForm: (next) => {
      setFormState(next);
      setErrorText(null);
    },
    context: effectiveContext,
    problem: isFormUntouched(form) ? null : refundCreditProblem(form, effectiveContext, text),
    canConfirm: canConfirmRefund(form, effectiveContext) && !sender.isPending,
    isSubmitting: sender.isPending,
    errorText,
    outcome,
    confirm,
  };
}
