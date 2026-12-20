'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { translateBookingMessage } from '@/lib/i18n/booking-messages';
import { formatCurrency as formatCurrencyForLocale } from '@/lib/i18n/format';
import {
  calculateRefundAmount,
  getAvailableRefundActions,
  hasOnlinePayments,
  type PaymentRecord,
  type RefundAction,
  resolveRefundAction,
  resolveTotalPaid,
  validatePartialRefund,
} from '@/lib/services/booking/cancel-refund-helpers';
import { useBooking, useCancelBooking } from '@/hooks/queries/useBookings';
import { useAppLocale } from '@/hooks/useAppLocale';

import StandardModal from './StandardModal';

import type { Translate } from '@/lib/i18n/translate';

interface SuccessData {
  total_refunded: number;
  stripe_refunded: number;
  cash_refunded: number;
  refunds_pending: boolean;
}

interface CancelBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  bookingNumber: string;
}

type CancelBookingFn = (vars: {
  bookingId: string;
  refundAmount: number;
  reason: string;
}) => Promise<unknown>;

function useMoney(): (amount: number) => string {
  const locale = useAppLocale();
  return (amount) => formatCurrencyForLocale(amount, locale);
}

const strongText = (chunks: React.ReactNode) => <strong>{chunks}</strong>;
const isolated = (chunks: React.ReactNode) => <bdi>{chunks}</bdi>;
const richTags = { strong: strongText, bdi: isolated };

function LoadingSpinner() {
  const translate = useTranslations('bookings.cancel');
  return (
    <div className="py-8 text-center">
      <div className="mx-auto h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
      <p className="mt-4 text-gray-600">{translate('loading')}</p>
    </div>
  );
}

function OnlineRefundNotice({ amount, pending }: { amount: number; pending: boolean }) {
  const translate = useTranslations('bookings.cancel');
  const formatCurrency = useMoney();
  return (
    <div className="rounded-lg border border-green-200 bg-green-50 p-4">
      <p className="text-base text-green-800">
        {translate.rich(pending ? 'refundRequested' : 'refundAutomatic', {
          amount: formatCurrency(amount),
          ...richTags,
        })}
      </p>
    </div>
  );
}

function CashRefundWarning({ amount }: { amount: number }) {
  const translate = useTranslations('bookings.cancel');
  const formatCurrency = useMoney();
  return (
    <div className="rounded-lg border-2 border-yellow-400 bg-yellow-50 p-4">
      <div className="flex items-start gap-3">
        <svg
          className="mt-0.5 h-6 w-6 shrink-0 text-yellow-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          />
        </svg>
        <div>
          <p className="mb-1 text-base font-bold text-yellow-900">{translate('cashTitle')}</p>
          <p className="text-base text-yellow-800">
            {translate.rich('cashRegistered', { amount: formatCurrency(amount), ...richTags })}
          </p>
        </div>
      </div>
    </div>
  );
}

function CancelSuccessContent({
  successData,
  onDone,
}: {
  successData: SuccessData;
  onDone: () => void;
}) {
  const translate = useTranslations('bookings.cancel');
  const translateCommon = useTranslations('common');
  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <svg
            className="h-8 w-8 text-green-700"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="mb-4 text-xl font-bold text-gray-900">{translate('successTitle')}</h3>
      </div>
      <div className="space-y-4">
        {successData.stripe_refunded > 0 && (
          <OnlineRefundNotice
            amount={successData.stripe_refunded}
            pending={successData.refunds_pending}
          />
        )}
        {successData.cash_refunded > 0 && <CashRefundWarning amount={successData.cash_refunded} />}
      </div>
      <div className="flex justify-end border-t pt-4">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-black transition-colors hover:bg-yellow-500"
        >
          {translateCommon('actions.close')}
        </button>
      </div>
    </div>
  );
}

function RefundOptionRadio({
  value,
  checked,
  onChange,
  disabled,
  children,
}: {
  value: RefundAction;
  checked: boolean;
  onChange: (value: RefundAction) => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start rounded-lg border-2 p-4 transition-colors hover:bg-gray-50">
      <input
        type="radio"
        name="refund_action"
        value={value}
        checked={checked}
        onChange={(e) => onChange(e.target.value as RefundAction)}
        className="me-3 mt-1"
        disabled={disabled}
      />
      <div className="flex-1">{children}</div>
    </label>
  );
}

function FullRefundOption({
  checked,
  onChange,
  disabled,
  totalPaid,
  hasOnlinePayment,
}: {
  checked: boolean;
  onChange: (action: RefundAction) => void;
  disabled: boolean;
  totalPaid: number;
  hasOnlinePayment: boolean;
}) {
  const translate = useTranslations('bookings.cancel');
  const formatCurrency = useMoney();
  return (
    <RefundOptionRadio
      value="full_refund"
      checked={checked}
      onChange={onChange}
      disabled={disabled}
    >
      <div className="font-medium text-gray-900">
        {translate('fullRefund')}
        {hasOnlinePayment && <span className="ms-2 text-gray-500">{translate('paidOnline')}</span>}
      </div>
      <div className="mt-1 text-sm text-gray-600">
        <bdi>{formatCurrency(totalPaid)}</bdi>
      </div>
    </RefundOptionRadio>
  );
}

function PartialRefundOption({
  checked,
  onChange,
  disabled,
  totalPaid,
  refundAmount,
  onRefundAmountChange,
}: {
  checked: boolean;
  onChange: (action: RefundAction) => void;
  disabled: boolean;
  totalPaid: number;
  refundAmount: string;
  onRefundAmountChange: (amount: string) => void;
}) {
  const translate = useTranslations('bookings.cancel');
  const formatCurrency = useMoney();
  return (
    <RefundOptionRadio
      value="partial_refund"
      checked={checked}
      onChange={onChange}
      disabled={disabled}
    >
      <div className="mb-2 font-medium text-gray-900">{translate('partialRefund')}</div>
      <div className="relative">
        <span className="absolute start-3 top-1/2 -translate-y-1/2 transform text-gray-500">€</span>
        <input
          type="number"
          step="0.01"
          min="0"
          max={totalPaid}
          value={refundAmount}
          onChange={(e) => onRefundAmountChange(e.target.value)}
          placeholder="0.00"
          dir="ltr"
          className="w-full rounded-lg border border-gray-300 py-2 ps-8 pe-4 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          disabled={disabled || !checked}
        />
      </div>
      <div className="mt-1 text-xs text-gray-500">
        {translate('maximum', { amount: formatCurrency(totalPaid) })}
      </div>
    </RefundOptionRadio>
  );
}

function NoRefundOption({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (action: RefundAction) => void;
  disabled: boolean;
}) {
  const translate = useTranslations('bookings.cancel');
  return (
    <RefundOptionRadio value="no_refund" checked={checked} onChange={onChange} disabled={disabled}>
      <div className="font-medium text-gray-900">{translate('noRefund')}</div>
      <div className="mt-1 text-sm text-gray-600">{translate('onlyCancel')}</div>
    </RefundOptionRadio>
  );
}

function RefundOptionsSection({
  refundAction,
  onRefundActionChange,
  refundAmount,
  onRefundAmountChange,
  totalPaid,
  hasOnlinePayment,
  loading,
}: {
  refundAction: RefundAction;
  onRefundActionChange: (action: RefundAction) => void;
  refundAmount: string;
  onRefundAmountChange: (amount: string) => void;
  totalPaid: number;
  hasOnlinePayment: boolean;
  loading: boolean;
}) {
  const translate = useTranslations('bookings.cancel');
  const availableActions = getAvailableRefundActions(totalPaid);
  return (
    <div className="space-y-4">
      <div className="mb-3 text-sm font-medium text-gray-700">{translate('refundOption')}</div>
      {availableActions.includes('full_refund') && (
        <FullRefundOption
          checked={refundAction === 'full_refund'}
          onChange={onRefundActionChange}
          disabled={loading}
          totalPaid={totalPaid}
          hasOnlinePayment={hasOnlinePayment}
        />
      )}
      {availableActions.includes('partial_refund') && (
        <PartialRefundOption
          checked={refundAction === 'partial_refund'}
          onChange={onRefundActionChange}
          disabled={loading}
          totalPaid={totalPaid}
          refundAmount={refundAmount}
          onRefundAmountChange={onRefundAmountChange}
        />
      )}
      <NoRefundOption
        checked={refundAction === 'no_refund'}
        onChange={onRefundActionChange}
        disabled={loading}
      />
    </div>
  );
}

function PaymentSummary({ totalPaid }: { totalPaid: number }) {
  const translate = useTranslations('bookings.cancel');
  const formatCurrency = useMoney();
  return (
    <div className="rounded-lg bg-gray-50 p-4">
      <div className="mb-1 text-sm text-gray-600">{translate('currentlyPaid')}</div>
      <div className="text-2xl font-bold text-gray-900">
        <bdi>{formatCurrency(totalPaid)}</bdi>
      </div>
    </div>
  );
}

function ErrorBanner({ error }: { error: string | null }) {
  if (!error) {
    return null;
  }
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-sm text-red-800">{error}</p>
    </div>
  );
}

function CashWarning({
  hasOnlinePayment,
  refundAction,
}: {
  hasOnlinePayment: boolean;
  refundAction: RefundAction;
}) {
  const translate = useTranslations('bookings.cancel');
  if (hasOnlinePayment || refundAction === 'no_refund') {
    return null;
  }
  return (
    <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
      <p className="text-sm text-yellow-800">{translate.rich('cashWarning', richTags)}</p>
    </div>
  );
}

function ReasonField({
  reason,
  onReasonChange,
  loading,
}: {
  reason: string;
  onReasonChange: (reason: string) => void;
  loading: boolean;
}) {
  const translate = useTranslations('bookings.cancel');
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">
        {translate('reasonLabel')}
      </label>
      <textarea
        value={reason}
        onChange={(e) => onReasonChange(e.target.value)}
        placeholder={translate('reasonPlaceholder')}
        rows={3}
        dir="auto"
        className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
        disabled={loading}
      />
    </div>
  );
}

function FormActions({
  loading,
  isSubmitDisabled,
  onClose,
  onSubmit,
}: {
  loading: boolean;
  isSubmitDisabled: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const translate = useTranslations('bookings.cancel');
  const translateCommon = useTranslations('common');
  return (
    <div className="flex flex-wrap justify-end gap-4 pt-4">
      <button
        type="button"
        onClick={onClose}
        disabled={loading}
        className="rounded-lg border-2 border-gray-300 px-6 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
      >
        {translateCommon('actions.cancel')}
      </button>
      <button
        type="button"
        onClick={onSubmit}
        disabled={isSubmitDisabled}
        className="rounded-lg bg-red-600 px-6 py-2 font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? translateCommon('status.busy') : translate('submit')}
      </button>
    </div>
  );
}

interface CancelFormContentProps {
  totalPaid: number;
  hasOnlinePayment: boolean;
  error: string | null;
  refundAction: RefundAction;
  onRefundActionChange: (action: RefundAction) => void;
  refundAmount: string;
  onRefundAmountChange: (amount: string) => void;
  reason: string;
  onReasonChange: (reason: string) => void;
  loading: boolean;
  onSubmit: () => void;
  onClose: () => void;
}

function CancelFormContent({
  totalPaid,
  hasOnlinePayment,
  error,
  refundAction,
  onRefundActionChange,
  refundAmount,
  onRefundAmountChange,
  reason,
  onReasonChange,
  loading,
  onSubmit,
  onClose,
}: CancelFormContentProps) {
  const isSubmitDisabled =
    loading ||
    (refundAction === 'partial_refund' && (!refundAmount || parseFloat(refundAmount) <= 0));

  return (
    <div className="space-y-6">
      <PaymentSummary totalPaid={totalPaid} />
      <ErrorBanner error={error} />
      <CashWarning hasOnlinePayment={hasOnlinePayment} refundAction={refundAction} />
      <RefundOptionsSection
        refundAction={refundAction}
        onRefundActionChange={onRefundActionChange}
        refundAmount={refundAmount}
        onRefundAmountChange={onRefundAmountChange}
        totalPaid={totalPaid}
        hasOnlinePayment={hasOnlinePayment}
        loading={loading}
      />
      <ReasonField reason={reason} onReasonChange={onReasonChange} loading={loading} />
      <FormActions
        loading={loading}
        isSubmitDisabled={isSubmitDisabled}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </div>
  );
}

type PaymentLoaderState = {
  totalPaid: number;
  hasOnlinePayment: boolean;
  fetchingData: boolean;
  fetchError: string | null;
};

/**
 * Wraps the same organizer-booking-detail read `useBooking` already exposes.
 * Passing `undefined` while the modal is closed relies on the hook's own
 * `enabled: Boolean(bookingId)` gate, matching the old `if (isOpen) ...` gate.
 * Sharing the query key with the parent page's own `useBooking(bookingId)`
 * call also means opening this modal no longer triggers a duplicate fetch.
 */
function usePaymentLoader(isOpen: boolean, bookingId: string): PaymentLoaderState {
  const translate = useTranslations('bookings');
  const bookingQuery = useBooking(isOpen ? bookingId : undefined);
  const payments = (bookingQuery.data?.booking.payments ?? []) as PaymentRecord[];

  return {
    totalPaid: resolveTotalPaid(bookingQuery.data?.booking.balance, payments),
    hasOnlinePayment: hasOnlinePayments(payments),
    fetchingData: bookingQuery.isPending,
    fetchError: bookingQuery.error
      ? translateBookingMessage(bookingQuery.error.message, translate)
      : null,
  };
}

type FormState = {
  refundAction: RefundAction;
  refundAmount: string;
  reason: string;
  error: string | null;
  successData: SuccessData | null;
};

type FormAction =
  | { type: 'SET_REFUND_ACTION'; payload: RefundAction }
  | { type: 'SET_REFUND_AMOUNT'; payload: string }
  | { type: 'SET_REASON'; payload: string }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_SUCCESS'; payload: SuccessData }
  | { type: 'RESET' };

function formReducer(state: FormState, action: FormAction): FormState {
  switch (action.type) {
    case 'SET_REFUND_ACTION':
      return { ...state, refundAction: action.payload };
    case 'SET_REFUND_AMOUNT':
      return { ...state, refundAmount: action.payload };
    case 'SET_REASON':
      return { ...state, reason: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'SET_SUCCESS':
      return { ...state, successData: action.payload };
    case 'RESET':
      return {
        refundAction: 'full_refund',
        refundAmount: '',
        reason: '',
        error: null,
        successData: null,
      };
    default:
      return state;
  }
}

type SubmitCancellationParams = {
  cancelBookingMutation: CancelBookingFn;
  bookingId: string;
  refundAction: RefundAction;
  refundAmount: string;
  totalPaid: number;
  reason: string;
  onClose: () => void;
  setLoading: (v: boolean) => void;
  setError: (v: string | null) => void;
  setSuccessData: (v: SuccessData | null) => void;
  /** `bookings.cancel` namespace: validation messages. */
  translate: Translate;
  /** `bookings` namespace: API error mapping and the generic failure. */
  translateBookings: Translate;
};

async function callCancelMutation(vars: {
  cancelBookingMutation: CancelBookingFn;
  bookingId: string;
  amount: number;
  reason: string;
}) {
  const { cancelBookingMutation, bookingId, amount, reason } = vars;
  return (await cancelBookingMutation({ bookingId, refundAmount: amount, reason })) as {
    success?: boolean;
    total_refunded?: number;
    stripe_refunded?: number;
    cash_refunded?: number;
    refunds_pending?: boolean;
  };
}

function buildSuccessData(
  responseData: Awaited<ReturnType<typeof callCancelMutation>>,
  amount: number,
): SuccessData {
  return {
    total_refunded: responseData.total_refunded || amount,
    stripe_refunded: responseData.stripe_refunded || 0,
    cash_refunded: responseData.cash_refunded || 0,
    refunds_pending: responseData.refunds_pending === true,
  };
}

export async function executeSubmitCancellation(params: SubmitCancellationParams) {
  const {
    cancelBookingMutation,
    bookingId,
    refundAction,
    refundAmount,
    totalPaid,
    reason,
    onClose,
    setLoading,
    setError,
    setSuccessData,
    translate,
    translateBookings,
  } = params;
  try {
    setLoading(true);
    setError(null);
    if (refundAction === 'partial_refund') {
      const validationError = validatePartialRefund(refundAmount, totalPaid, translate);
      if (validationError) {
        setError(validationError);
        return;
      }
    }
    const amount = calculateRefundAmount(refundAction, totalPaid, refundAmount);
    const responseData = await callCancelMutation({
      cancelBookingMutation,
      bookingId,
      amount,
      reason,
    });
    if (amount > 0) {
      setSuccessData(buildSuccessData(responseData, amount));
    } else {
      onClose();
    }
  } catch (err: unknown) {
    setError(
      err instanceof Error
        ? translateBookingMessage(err.message, translateBookings)
        : translateBookings('cancel.failed'),
    );
  } finally {
    setLoading(false);
  }
}

interface ModalContentProps {
  fetchingData: boolean;
  successData: SuccessData | null;
  formProps: CancelFormContentProps;
  onDone: () => void;
}

function ModalContent({ fetchingData, successData, formProps, onDone }: ModalContentProps) {
  if (fetchingData) {
    return <LoadingSpinner />;
  }
  if (successData) {
    return <CancelSuccessContent successData={successData} onDone={onDone} />;
  }
  return <CancelFormContent {...formProps} />;
}

type CancelFormHookParams = {
  isOpen: boolean;
  bookingId: string;
  totalPaid: number;
  onClose: () => void;
};

type CancelFormHookResult = {
  form: FormState;
  dispatch: React.Dispatch<FormAction>;
  loading: boolean;
  handleSubmit: () => void;
};

function useCancelBookingForm(params: CancelFormHookParams): CancelFormHookResult {
  const { isOpen, bookingId, totalPaid, onClose } = params;
  const [form, dispatch] = useReducer(formReducer, {
    refundAction: 'full_refund',
    refundAmount: '',
    reason: '',
    error: null,
    successData: null,
  });
  const [loading, setLoading] = useState(false);
  const submitInFlight = useRef(false);
  const cancelMutation = useCancelBooking();
  const translateCancel = useTranslations('bookings.cancel');
  const translateBookings = useTranslations('bookings');

  useEffect(() => {
    if (!isOpen) {
      dispatch({ type: 'RESET' });
    }
  }, [isOpen]);

  const setError = (msg: string | null) => dispatch({ type: 'SET_ERROR', payload: msg });
  const setSuccessData = (data: SuccessData | null) =>
    data && dispatch({ type: 'SET_SUCCESS', payload: data });

  const handleSubmit = async () => {
    if (submitInFlight.current) {
      return;
    }
    submitInFlight.current = true;
    try {
      await runSubmit();
    } finally {
      submitInFlight.current = false;
    }
  };

  const runSubmit = () =>
    executeSubmitCancellation({
      cancelBookingMutation: cancelMutation.mutateAsync,
      bookingId,
      refundAction: resolveRefundAction(form.refundAction, totalPaid),
      refundAmount: form.refundAmount,
      totalPaid,
      reason: form.reason,
      onClose,
      setLoading,
      setError,
      setSuccessData,
      translate: translateCancel,
      translateBookings,
    });

  return { form, dispatch, loading, handleSubmit };
}

type BuildFormPropsParams = {
  form: FormState;
  dispatch: React.Dispatch<FormAction>;
  totalPaid: number;
  hasOnlinePayment: boolean;
  combinedError: string | null;
  loading: boolean;
  onSubmit: () => void;
  onClose: () => void;
};

function buildCancelFormProps(params: BuildFormPropsParams): CancelFormContentProps {
  const { form, dispatch, totalPaid, hasOnlinePayment, combinedError, loading, onSubmit, onClose } =
    params;
  return {
    totalPaid,
    hasOnlinePayment,
    error: combinedError,
    refundAction: resolveRefundAction(form.refundAction, totalPaid),
    onRefundActionChange: (action) => dispatch({ type: 'SET_REFUND_ACTION', payload: action }),
    refundAmount: form.refundAmount,
    onRefundAmountChange: (amount) => dispatch({ type: 'SET_REFUND_AMOUNT', payload: amount }),
    reason: form.reason,
    onReasonChange: (text) => dispatch({ type: 'SET_REASON', payload: text }),
    loading,
    onSubmit,
    onClose,
  };
}

export default function CancelBookingModal({
  isOpen,
  onClose,
  bookingId,
  bookingNumber: _bookingNumber,
}: CancelBookingModalProps) {
  const translate = useTranslations('bookings.cancel');
  const { totalPaid, hasOnlinePayment, fetchingData, fetchError } = usePaymentLoader(
    isOpen,
    bookingId,
  );
  const { form, dispatch, loading, handleSubmit } = useCancelBookingForm({
    isOpen,
    bookingId,
    totalPaid,
    onClose,
  });

  const formProps = buildCancelFormProps({
    form,
    dispatch,
    totalPaid,
    hasOnlinePayment,
    combinedError: form.error ?? fetchError,
    loading,
    onSubmit: handleSubmit,
    onClose,
  });

  return (
    <StandardModal
      isOpen={isOpen}
      title={form.successData ? translate('doneTitle') : translate('submit')}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="md"
    >
      <ModalContent
        fetchingData={fetchingData}
        successData={form.successData}
        formProps={formProps}
        onDone={onClose}
      />
    </StandardModal>
  );
}
