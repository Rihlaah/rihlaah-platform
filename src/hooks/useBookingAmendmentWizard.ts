'use client';

import { type Dispatch, useEffect, useMemo, useReducer, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import { type AmendmentResult } from '@/lib/booking-amendment/amendment-apply-outcome';
import { localizeAmendmentMessage } from '@/lib/booking-amendment/amendment-copy';
import {
  creditChoiceProblem,
  type CreditContext,
  defaultCreditForm,
} from '@/lib/booking-amendment/amendment-credit-form';
import {
  buildAmendmentRequest,
  buildApplyRequest,
} from '@/lib/booking-amendment/amendment-wizard-request';
import {
  initialWizardState,
  type WizardAction,
  wizardReducer,
  type WizardState,
  type WizardStep,
} from '@/lib/booking-amendment/amendment-wizard-state';
import { stepProblemIn } from '@/lib/booking-amendment/amendment-wizard-validation';
import { queryKeys } from '@/lib/query-keys';
import {
  AmendmentApiError,
  useAmendmentOptions,
  useAmendmentPreview,
  useApplyAmendment,
} from '@/hooks/queries/useBookingAmendment';
import { useAmendmentText } from '@/hooks/useAmendmentText';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

import type { WizardContext } from '@/lib/booking-amendment/amendment-wizard-persons';
import type { AmendmentCreditChoice } from '@/lib/services/booking/amendment/amendment-request.schema';
import type { AmendmentIssue } from '@/lib/services/booking/amendment/amendment-types';

/** Card #646: state, data, preview and confirm of the "Boeking wijzigen" wizard. */

export interface WizardBooking {
  id: string;
  /** bookings.version (B15); falls back to the options' version. */
  version?: number | null;
  /** Ticket 11; absent = the server checks the online maximum. */
  refundable_online?: number | null;
}

export interface ConfirmedAmendment extends AmendmentResult {
  creditChoice: AmendmentCreditChoice;
  previewTotal: number;
  /** Credit the overview showed before the choice (0 = none). */
  credit: number;
}

const PREVIEW_DEBOUNCE_MS = 400;
const PREVIEW_STEPS: WizardStep[] = ['discount', 'overview'];

function useWizardData(bookingId: string, state: WizardState, version: number | null) {
  const baseQuery = useAmendmentOptions(bookingId, null);
  const targetQuery = useAmendmentOptions(bookingId, state.tripId, Boolean(state.tripId));
  const base = baseQuery.data;
  const target = state.tripId ? (targetQuery.data ?? null) : null;
  const unknownName = useAmendmentText().translate('unknownName');
  const context = useMemo<WizardContext | null>(
    () => (base ? { version: version ?? base.version, base, target, unknownName } : null),
    [base, target, version, unknownName],
  );
  return { baseQuery, targetQuery, context, targetReady: !state.tripId || Boolean(target) };
}

function useRoomSuggestions(dispatch: Dispatch<WizardAction>, context: WizardContext | null) {
  const target = context?.target ?? null;
  useEffect(() => {
    if (target) {
      dispatch({ type: 'applyRoomSuggestions', suggestions: target.room_type_suggestions });
    }
  }, [target, dispatch]);
}

function useWizardPreview(input: {
  bookingId: string;
  state: WizardState;
  context: WizardContext | null;
  enabled: boolean;
}) {
  const { state, context } = input;
  const wanted = input.enabled && context !== null && PREVIEW_STEPS.includes(state.step);
  const json = wanted ? JSON.stringify(buildAmendmentRequest(state, context)) : null;
  const debounced = useDebouncedValue(json, PREVIEW_DEBOUNCE_MS);
  const query = useAmendmentPreview(input.bookingId, json === null ? null : debounced);
  const isCurrent = json !== null && debounced === json && !query.isFetching && !query.isError;
  return { query, isCurrent };
}

function useReloadOnStaleVersion(bookingId: string, error: Error | null) {
  const queryClient = useQueryClient();
  const stale = error instanceof AmendmentApiError && error.code === 'VERSION_MISMATCH';
  useEffect(() => {
    if (stale) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.detail(bookingId) });
    }
  }, [stale, bookingId, queryClient]);
}

function useCreditDefaults(dispatch: Dispatch<WizardAction>, credit: CreditContext) {
  const { credit: amount, maxOnline } = credit;
  useEffect(() => {
    if (amount > 0) {
      dispatch({
        type: 'setCredit',
        credit: defaultCreditForm('full', { credit: amount, maxOnline }),
      });
    }
  }, [amount, maxOnline, dispatch]);
}

export type WizardPreview = ReturnType<typeof useWizardPreview>;

interface ConfirmInput {
  bookingId: string;
  state: WizardState;
  context: WizardContext | null;
  preview: WizardPreview;
  onConfirmed: (result: ConfirmedAmendment) => void;
  /** true from the moment "Bevestigen" is pressed until the apply failed (previews stay off). */
  setSealed: (sealed: boolean) => void;
}

function applyRequestOf(input: ConfirmInput) {
  const preview = input.preview.query.data;
  if (!input.context || !preview) {
    return null;
  }
  const request = buildApplyRequest({ state: input.state, context: input.context, preview });
  return request
    ? { request, previewTotal: preview.new_total, credit: preview.credit_after }
    : null;
}

function useWizardConfirm(input: ConfirmInput) {
  const apply = useApplyAmendment(input.bookingId);
  const text = useAmendmentText();
  const [notice, setNotice] = useState<string | null>(null);
  const [applyErrors, setApplyErrors] = useState<AmendmentIssue[]>([]);
  const confirm = async () => {
    const prepared = applyRequestOf(input);
    if (!prepared) {
      return;
    }
    const { request } = prepared;
    setNotice(null);
    setApplyErrors([]);
    input.setSealed(true);
    const outcome = await apply.mutateAsync(request).catch(() => null);
    if (outcome?.kind === 'success') {
      const previewTotal = prepared.previewTotal + request.credit_choice.retained_amount;
      input.onConfirmed({
        ...outcome.result,
        creditChoice: request.credit_choice,
        previewTotal,
        credit: prepared.credit,
      });
      return;
    }
    input.setSealed(false);
    setNotice(
      outcome
        ? localizeAmendmentMessage(outcome.message, text)
        : text.translate('messages.generic'),
    );
    setApplyErrors(outcome?.kind === 'invalid' ? outcome.errors : []);
  };
  return { confirm, confirming: apply.isPending, notice, applyErrors };
}

function canConfirmNow(input: {
  state: WizardState;
  preview: WizardPreview;
  creditProblem: string | null;
  confirming: boolean;
}): boolean {
  const data = input.preview.query.data;
  return (
    input.state.step === 'overview' &&
    input.preview.isCurrent &&
    Boolean(data) &&
    data!.errors.length === 0 &&
    input.creditProblem === null &&
    !input.confirming
  );
}

export function useBookingAmendmentWizard(booking: WizardBooking) {
  const [state, dispatch] = useReducer(wizardReducer, undefined, initialWizardState);
  const data = useWizardData(booking.id, state, booking.version ?? null);
  useRoomSuggestions(dispatch, data.context);
  const [result, setResult] = useState<ConfirmedAmendment | null>(null);
  const [sealed, setSealed] = useState(false);
  const preview = useWizardPreview({
    bookingId: booking.id,
    state,
    context: data.context,
    enabled: data.targetReady && result === null && !sealed,
  });
  useReloadOnStaleVersion(booking.id, preview.query.error);
  const creditContext: CreditContext = {
    credit: preview.query.data?.credit_after ?? 0,
    maxOnline: booking.refundable_online ?? null,
  };
  useCreditDefaults(dispatch, creditContext);
  const confirmation = useWizardConfirm({
    bookingId: booking.id,
    state,
    context: data.context,
    preview,
    onConfirmed: setResult,
    setSealed,
  });
  const text = useAmendmentText();
  const creditProblem = creditChoiceProblem(state.credit, creditContext, text);
  return {
    state,
    dispatch,
    ...data,
    preview,
    creditContext,
    creditProblem,
    stepProblem: data.context ? stepProblemIn(text)(state.step, state, data.context) : null,
    canConfirm: canConfirmNow({
      state,
      preview,
      creditProblem,
      confirming: confirmation.confirming,
    }),
    ...confirmation,
    result,
  };
}

export type BookingAmendmentWizard = ReturnType<typeof useBookingAmendmentWizard>;
