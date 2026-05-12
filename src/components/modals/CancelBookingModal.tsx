'use client';

import { useEffect, useReducer, useState } from 'react';

import { sendBookingCancellationEmail } from '@/lib/actions/booking';
import { supabase } from '@/lib/supabase/client';

import StandardModal from './StandardModal';

interface PaymentRecord {
  stripe_status: string;
  payment_type: string;
  amount: number | string;
  stripe_payment_intent_id?: string;
  [key: string]: unknown;
}

type RefundAction = 'full_refund' | 'partial_refund' | 'no_refund';

interface SuccessData {
  total_refunded: number;
  stripe_refunded: number;
  cash_refunded: number;
}

interface CancelBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  bookingNumber: string;
  onSuccess: () => void;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount);
}

function getSupabaseCleanUrl() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
  }
  return supabaseUrl.replace(/\/$/, '');
}

async function getSessionToken(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }
  return session.access_token;
}

function calculateTotalPaid(payments: PaymentRecord[]) {
  return payments
    .filter((pm) => pm.stripe_status === 'paid' && pm.payment_type !== 'refund')
    .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);
}

function hasStripePayments(payments: PaymentRecord[]) {
  return payments.some(
    (pm) => pm.stripe_payment_intent_id && pm.stripe_payment_intent_id.startsWith('pi_'),
  );
}

function calculateRefundAmount(action: RefundAction, totalPaid: number, partialAmount: string) {
  if (action === 'full_refund') {
    return totalPaid;
  }
  if (action === 'partial_refund') {
    return parseFloat(partialAmount);
  }
  return 0;
}

function validatePartialRefund(refundAmount: string, totalPaid: number): string | null {
  const amount = parseFloat(refundAmount);
  if (isNaN(amount) || amount <= 0) {
    return 'Voer een geldig bedrag in voor gedeeltelijke terugbetaling';
  }
  if (amount > totalPaid) {
    return `Het terugbetalingsbedrag mag niet hoger zijn dan het betaalde bedrag (€${totalPaid.toFixed(2)})`;
  }
  return null;
}

function LoadingSpinner() {
  return (
    <div className="py-8 text-center">
      <div className="mx-auto h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
      <p className="mt-4 text-gray-600">Gegevens ophalen...</p>
    </div>
  );
}

function StripeRefundNotice({ amount }: { amount: number }) {
  return (
    <div className="rounded-lg border border-green-200 bg-green-50 p-4">
      <p className="text-base text-green-800">
        <strong>✓ {formatCurrency(amount)}</strong> is automatisch teruggestort via Stripe.
      </p>
    </div>
  );
}

function CashRefundWarning({ amount }: { amount: number }) {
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
          <p className="mb-1 text-base font-bold text-yellow-900">Let op: Contante terugbetaling</p>
          <p className="text-base text-yellow-800">
            <strong>{formatCurrency(amount)}</strong> is als contante terugbetaling geregistreerd. U
            dient dit bedrag zelf aan de klant terug te geven.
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
  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <svg
            className="h-8 w-8 text-green-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="mb-4 text-xl font-bold text-gray-900">Boeking succesvol geannuleerd</h3>
      </div>
      <div className="space-y-4">
        {successData.stripe_refunded > 0 && (
          <StripeRefundNotice amount={successData.stripe_refunded} />
        )}
        {successData.cash_refunded > 0 && <CashRefundWarning amount={successData.cash_refunded} />}
      </div>
      <div className="flex justify-end border-t pt-4">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-black transition-colors hover:bg-yellow-500"
        >
          Sluiten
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
        className="mt-1 mr-3"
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
  hasStripePayment,
}: {
  checked: boolean;
  onChange: (action: RefundAction) => void;
  disabled: boolean;
  totalPaid: number;
  hasStripePayment: boolean;
}) {
  return (
    <RefundOptionRadio
      value="full_refund"
      checked={checked}
      onChange={onChange}
      disabled={disabled}
    >
      <div className="font-medium text-gray-900">
        Volledige terugbetaling
        {hasStripePayment && <span className="ml-2 text-gray-500">(Via Stripe)</span>}
      </div>
      <div className="mt-1 text-sm text-gray-600">{formatCurrency(totalPaid)}</div>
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
  return (
    <RefundOptionRadio
      value="partial_refund"
      checked={checked}
      onChange={onChange}
      disabled={disabled}
    >
      <div className="mb-2 font-medium text-gray-900">Gedeeltelijke terugbetaling</div>
      <div className="relative">
        <span className="absolute top-1/2 left-3 -translate-y-1/2 transform text-gray-500">€</span>
        <input
          type="number"
          step="0.01"
          min="0"
          max={totalPaid}
          value={refundAmount}
          onChange={(e) => onRefundAmountChange(e.target.value)}
          placeholder="0.00"
          className="w-full rounded-lg border border-gray-300 py-2 pr-4 pl-8 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          disabled={disabled || !checked}
        />
      </div>
      <div className="mt-1 text-xs text-gray-500">Maximaal: {formatCurrency(totalPaid)}</div>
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
  return (
    <RefundOptionRadio value="no_refund" checked={checked} onChange={onChange} disabled={disabled}>
      <div className="font-medium text-gray-900">Geen terugbetaling</div>
      <div className="mt-1 text-sm text-gray-600">Alleen boeking annuleren</div>
    </RefundOptionRadio>
  );
}

function RefundOptionsSection({
  refundAction,
  onRefundActionChange,
  refundAmount,
  onRefundAmountChange,
  totalPaid,
  hasStripePayment,
  loading,
}: {
  refundAction: RefundAction;
  onRefundActionChange: (action: RefundAction) => void;
  refundAmount: string;
  onRefundAmountChange: (amount: string) => void;
  totalPaid: number;
  hasStripePayment: boolean;
  loading: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="mb-3 text-sm font-medium text-gray-700">Terugbetalingsoptie</div>
      <FullRefundOption
        checked={refundAction === 'full_refund'}
        onChange={onRefundActionChange}
        disabled={loading}
        totalPaid={totalPaid}
        hasStripePayment={hasStripePayment}
      />
      <PartialRefundOption
        checked={refundAction === 'partial_refund'}
        onChange={onRefundActionChange}
        disabled={loading}
        totalPaid={totalPaid}
        refundAmount={refundAmount}
        onRefundAmountChange={onRefundAmountChange}
      />
      <NoRefundOption
        checked={refundAction === 'no_refund'}
        onChange={onRefundActionChange}
        disabled={loading}
      />
    </div>
  );
}

function PaymentSummary({ totalPaid }: { totalPaid: number }) {
  return (
    <div className="rounded-lg bg-gray-50 p-4">
      <div className="mb-1 text-sm text-gray-600">Huidig betaald</div>
      <div className="text-2xl font-bold text-gray-900">{formatCurrency(totalPaid)}</div>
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
  hasStripePayment,
  refundAction,
}: {
  hasStripePayment: boolean;
  refundAction: RefundAction;
}) {
  if (hasStripePayment || refundAction === 'no_refund') {
    return null;
  }
  return (
    <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
      <p className="text-sm text-yellow-800">
        <strong>Let op:</strong> Deze betaling is contant gedaan. Regel de terugbetaling handmatig
        met de klant.
      </p>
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
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">Reden (optioneel)</label>
      <textarea
        value={reason}
        onChange={(e) => onReasonChange(e.target.value)}
        placeholder="Bijv. Klant heeft geboekt bij andere organization"
        rows={3}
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
  return (
    <div className="flex justify-end space-x-4 pt-4">
      <button
        type="button"
        onClick={onClose}
        disabled={loading}
        className="rounded-lg border-2 border-gray-300 px-6 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
      >
        Annuleren
      </button>
      <button
        type="button"
        onClick={onSubmit}
        disabled={isSubmitDisabled}
        className="rounded-lg bg-red-600 px-6 py-2 font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? 'Bezig...' : 'Boeking Annuleren'}
      </button>
    </div>
  );
}

interface CancelFormContentProps {
  totalPaid: number;
  hasStripePayment: boolean;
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
  hasStripePayment,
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
      <CashWarning hasStripePayment={hasStripePayment} refundAction={refundAction} />
      <RefundOptionsSection
        refundAction={refundAction}
        onRefundActionChange={onRefundActionChange}
        refundAmount={refundAmount}
        onRefundAmountChange={onRefundAmountChange}
        totalPaid={totalPaid}
        hasStripePayment={hasStripePayment}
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

async function fetchBookingPaymentData(bookingId: string) {
  const token = await getSessionToken();
  const cleanUrl = getSupabaseCleanUrl();

  const response = await fetch(`${cleanUrl}/functions/v1/organizer-booking-detail/${bookingId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch booking details');
  }

  const data = await response.json();
  const payments = data.booking.payments || [];

  return {
    totalPaid: calculateTotalPaid(payments),
    hasStripe: hasStripePayments(payments),
  };
}

async function submitCancellation(bookingId: string, refundAmount: number, reason: string) {
  const token = await getSessionToken();
  const cleanUrl = getSupabaseCleanUrl();

  const response = await fetch(`${cleanUrl}/functions/v1/cancel-booking`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      booking_id: bookingId,
      refund_amount: refundAmount,
      reason: reason || undefined,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(
      errorData.error || errorData.details || `HTTP ${response.status}: ${response.statusText}`,
    );
  }

  return response.json();
}

async function sendCancellationEmailIfNeeded(
  responseData: {
    success?: boolean;
    total_refunded?: number;
    stripe_refunded?: number;
    cash_refunded?: number;
  },
  bookingId: string,
  calculatedRefundAmount: number,
) {
  if (!responseData.success) {
    return;
  }
  const refundDetails = {
    total: responseData.total_refunded || calculatedRefundAmount || 0,
    stripe: responseData.stripe_refunded || 0,
    cash: responseData.cash_refunded || 0,
  };
  const emailResult = await sendBookingCancellationEmail(bookingId, refundDetails);
  if (!emailResult.success) {
    console.warn('[CancelBookingModal] Failed to send cancellation email:', emailResult.error);
  }
}

type PaymentLoaderState = {
  totalPaid: number;
  hasStripePayment: boolean;
  fetchingData: boolean;
  fetchError: string | null;
};

function usePaymentLoader(isOpen: boolean, bookingId: string): PaymentLoaderState {
  const [totalPaid, setTotalPaid] = useState(0);
  const [hasStripePayment, setHasStripePayment] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    const loadPaymentData = async () => {
      try {
        setFetchingData(true);
        setFetchError(null);
        const data = await fetchBookingPaymentData(bookingId);
        setTotalPaid(data.totalPaid);
        setHasStripePayment(data.hasStripe);
      } catch (err: unknown) {
        console.error('Error fetching payment data:', err);
        setFetchError(err instanceof Error ? err.message : 'Fout bij ophalen betalingsgegevens');
      } finally {
        setFetchingData(false);
      }
    };
    if (isOpen) {
      loadPaymentData();
    }
  }, [isOpen, bookingId]);

  return { totalPaid, hasStripePayment, fetchingData, fetchError };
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
  bookingId: string;
  refundAction: RefundAction;
  refundAmount: string;
  totalPaid: number;
  reason: string;
  onSuccess: () => void;
  onClose: () => void;
  setLoading: (v: boolean) => void;
  setError: (v: string | null) => void;
  setSuccessData: (v: SuccessData | null) => void;
};

async function executeSubmitCancellation(params: SubmitCancellationParams) {
  const {
    bookingId,
    refundAction,
    refundAmount,
    totalPaid,
    reason,
    onSuccess,
    onClose,
    setLoading,
    setError,
    setSuccessData,
  } = params;
  try {
    setLoading(true);
    setError(null);
    if (refundAction === 'partial_refund') {
      const validationError = validatePartialRefund(refundAmount, totalPaid);
      if (validationError) {
        setError(validationError);
        return;
      }
    }
    const amount = calculateRefundAmount(refundAction, totalPaid, refundAmount);
    const responseData = await submitCancellation(bookingId, amount, reason);
    await sendCancellationEmailIfNeeded(responseData, bookingId, amount);
    if (amount > 0) {
      setSuccessData({
        total_refunded: responseData.total_refunded || amount,
        stripe_refunded: responseData.stripe_refunded || 0,
        cash_refunded: responseData.cash_refunded || 0,
      });
    } else {
      onSuccess();
      onClose();
    }
  } catch (err: unknown) {
    console.error('Error cancelling booking:', err);
    setError(
      err instanceof Error
        ? err.message
        : 'Er is een fout opgetreden bij het annuleren van de boeking',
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
  onSuccess: () => void;
  onClose: () => void;
};

type CancelFormHookResult = {
  form: FormState;
  dispatch: React.Dispatch<FormAction>;
  loading: boolean;
  handleSubmit: () => void;
};

function useCancelBookingForm(params: CancelFormHookParams): CancelFormHookResult {
  const { isOpen, bookingId, totalPaid, onSuccess, onClose } = params;
  const [form, dispatch] = useReducer(formReducer, {
    refundAction: 'full_refund',
    refundAmount: '',
    reason: '',
    error: null,
    successData: null,
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      dispatch({ type: 'RESET' });
    }
  }, [isOpen]);

  const setError = (msg: string | null) => dispatch({ type: 'SET_ERROR', payload: msg });
  const setSuccessData = (data: SuccessData | null) =>
    data && dispatch({ type: 'SET_SUCCESS', payload: data });

  const handleSubmit = () =>
    executeSubmitCancellation({
      bookingId,
      refundAction: form.refundAction,
      refundAmount: form.refundAmount,
      totalPaid,
      reason: form.reason,
      onSuccess,
      onClose,
      setLoading,
      setError,
      setSuccessData,
    });

  return { form, dispatch, loading, handleSubmit };
}

type BuildFormPropsParams = {
  form: FormState;
  dispatch: React.Dispatch<FormAction>;
  totalPaid: number;
  hasStripePayment: boolean;
  combinedError: string | null;
  loading: boolean;
  onSubmit: () => void;
  onClose: () => void;
};

function buildCancelFormProps(params: BuildFormPropsParams): CancelFormContentProps {
  const { form, dispatch, totalPaid, hasStripePayment, combinedError, loading, onSubmit, onClose } =
    params;
  return {
    totalPaid,
    hasStripePayment,
    error: combinedError,
    refundAction: form.refundAction,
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
  onSuccess,
}: CancelBookingModalProps) {
  const { totalPaid, hasStripePayment, fetchingData, fetchError } = usePaymentLoader(
    isOpen,
    bookingId,
  );
  const { form, dispatch, loading, handleSubmit } = useCancelBookingForm({
    isOpen,
    bookingId,
    totalPaid,
    onSuccess,
    onClose,
  });

  const formProps = buildCancelFormProps({
    form,
    dispatch,
    totalPaid,
    hasStripePayment,
    combinedError: form.error ?? fetchError,
    loading,
    onSubmit: handleSubmit,
    onClose,
  });

  return (
    <StandardModal
      isOpen={isOpen}
      title={form.successData ? 'Annulering Voltooid' : 'Boeking Annuleren'}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="md"
    >
      <ModalContent
        fetchingData={fetchingData}
        successData={form.successData}
        formProps={formProps}
        onDone={() => {
          onSuccess();
          onClose();
        }}
      />
    </StandardModal>
  );
}
