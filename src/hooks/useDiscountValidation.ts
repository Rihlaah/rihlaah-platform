'use client';

import { useEffect, useState } from 'react';

import { validateDiscountCode } from '@/lib/actions/validate-discount';

interface DiscountValidationOptions {
  organisationId: string;
  tripId: string;
  subTotal: number;
  paxCount: number;
  discountCodeId: string | null;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountAmount: (amount: number) => void;
}

export interface DiscountValidationState {
  discountCode: string;
  isValidating: boolean;
  discountMessage: string | null;
  discountError: string | null;
  showDiscountInput: boolean;
  lastValidatedCode: string | null;
  setDiscountCode: (code: string) => void;
  setDiscountMessage: (msg: string | null) => void;
  setDiscountError: (err: string | null) => void;
  setShowDiscountInput: (show: boolean) => void;
  setLastValidatedCode: (code: string | null) => void;
  handleApplyDiscount: () => Promise<void>;
}

interface RevalidateParams {
  code: string;
  organisationId: string;
  tripId: string;
  subTotal: number;
  paxCount: number;
  setIsValidating: (value: boolean) => void;
  setDiscountAmount: (amount: number) => void;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountMessage: (msg: string | null) => void;
  setDiscountError: (err: string | null) => void;
  setLastValidatedSubtotal: (value: number) => void;
  setLastValidatedPaxCount: (value: number) => void;
}

interface InternalDiscountState {
  organisationId: string;
  tripId: string;
  subTotal: number;
  paxCount: number;
  discountCodeId: string | null;
  lastValidatedCode: string | null;
  lastValidatedSubtotal: number;
  lastValidatedPaxCount: number;
  setIsValidating: (value: boolean) => void;
  setDiscountAmount: (amount: number) => void;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountMessage: (msg: string | null) => void;
  setDiscountError: (err: string | null) => void;
  setLastValidatedSubtotal: (value: number) => void;
  setLastValidatedPaxCount: (value: number) => void;
}

function shouldRevalidateDiscount(state: InternalDiscountState): boolean {
  return !!(
    state.discountCodeId &&
    state.lastValidatedCode &&
    (state.subTotal !== state.lastValidatedSubtotal ||
      state.paxCount !== state.lastValidatedPaxCount)
  );
}

function buildRevalidateParams(state: InternalDiscountState): RevalidateParams {
  return {
    code: state.lastValidatedCode!,
    organisationId: state.organisationId,
    tripId: state.tripId,
    subTotal: state.subTotal,
    paxCount: state.paxCount,
    setIsValidating: state.setIsValidating,
    setDiscountAmount: state.setDiscountAmount,
    setDiscountCodeId: state.setDiscountCodeId,
    setDiscountMessage: state.setDiscountMessage,
    setDiscountError: state.setDiscountError,
    setLastValidatedSubtotal: state.setLastValidatedSubtotal,
    setLastValidatedPaxCount: state.setLastValidatedPaxCount,
  };
}

function useDiscountRevalidation(state: InternalDiscountState): void {
  useEffect(() => {
    if (!shouldRevalidateDiscount(state)) {
      return;
    }
    revalidateAppliedCode(buildRevalidateParams(state));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state.subTotal,
    state.paxCount,
    state.discountCodeId,
    state.lastValidatedSubtotal,
    state.lastValidatedPaxCount,
    state.lastValidatedCode,
    state.organisationId,
    state.tripId,
  ]);
}

function useDiscountValidationState() {
  const [discountCode, setDiscountCode] = useState<string>('');
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [discountMessage, setDiscountMessage] = useState<string | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [lastValidatedSubtotal, setLastValidatedSubtotal] = useState<number>(0);
  const [lastValidatedPaxCount, setLastValidatedPaxCount] = useState<number>(0);
  const [showDiscountInput, setShowDiscountInput] = useState<boolean>(false);
  const [lastValidatedCode, setLastValidatedCode] = useState<string | null>(null);
  return {
    discountCode,
    setDiscountCode,
    isValidating,
    setIsValidating,
    discountMessage,
    setDiscountMessage,
    discountError,
    setDiscountError,
    lastValidatedSubtotal,
    setLastValidatedSubtotal,
    lastValidatedPaxCount,
    setLastValidatedPaxCount,
    showDiscountInput,
    setShowDiscountInput,
    lastValidatedCode,
    setLastValidatedCode,
  };
}

function buildInternalState(
  options: DiscountValidationOptions,
  localState: ReturnType<typeof useDiscountValidationState>,
): InternalDiscountState {
  return {
    organisationId: options.organisationId,
    tripId: options.tripId,
    subTotal: options.subTotal,
    paxCount: options.paxCount,
    discountCodeId: options.discountCodeId,
    lastValidatedCode: localState.lastValidatedCode,
    lastValidatedSubtotal: localState.lastValidatedSubtotal,
    lastValidatedPaxCount: localState.lastValidatedPaxCount,
    setIsValidating: localState.setIsValidating,
    setDiscountAmount: options.setDiscountAmount,
    setDiscountCodeId: options.setDiscountCodeId,
    setDiscountMessage: localState.setDiscountMessage,
    setDiscountError: localState.setDiscountError,
    setLastValidatedSubtotal: localState.setLastValidatedSubtotal,
    setLastValidatedPaxCount: localState.setLastValidatedPaxCount,
  };
}

export function useDiscountValidation(options: DiscountValidationOptions): DiscountValidationState {
  const localState = useDiscountValidationState();
  const internalState = buildInternalState(options, localState);

  useDiscountRevalidation(internalState);

  const handleApplyDiscount = async () => {
    if (!localState.discountCode.trim()) {
      localState.setDiscountError('Voer een kortingscode in');
      return;
    }
    await applyDiscountCode({
      ...internalState,
      code: localState.discountCode.trim(),
      setLastValidatedCode: localState.setLastValidatedCode,
    });
  };

  return {
    discountCode: localState.discountCode,
    isValidating: localState.isValidating,
    discountMessage: localState.discountMessage,
    discountError: localState.discountError,
    showDiscountInput: localState.showDiscountInput,
    lastValidatedCode: localState.lastValidatedCode,
    setDiscountCode: localState.setDiscountCode,
    setDiscountMessage: localState.setDiscountMessage,
    setDiscountError: localState.setDiscountError,
    setShowDiscountInput: localState.setShowDiscountInput,
    setLastValidatedCode: localState.setLastValidatedCode,
    handleApplyDiscount,
  };
}

// ─── Private helpers ──────────────────────────────────────────────────────────

async function revalidateAppliedCode(params: RevalidateParams): Promise<void> {
  const {
    code,
    organisationId,
    tripId,
    subTotal,
    paxCount,
    setIsValidating,
    setDiscountAmount,
    setDiscountCodeId,
    setDiscountMessage,
    setDiscountError,
    setLastValidatedSubtotal,
    setLastValidatedPaxCount,
  } = params;

  setIsValidating(true);
  setDiscountError(null);
  setDiscountMessage(null);

  try {
    const result = await validateDiscountCode(code, organisationId, tripId, subTotal, paxCount);

    if (result.success) {
      setDiscountAmount(result.discountAmount);
      setDiscountCodeId(result.codeId || null);
      setDiscountMessage(result.message || 'Korting toegepast');
      setDiscountError(null);
      setLastValidatedSubtotal(subTotal);
      setLastValidatedPaxCount(paxCount);
    } else {
      setDiscountAmount(0);
      setDiscountCodeId(null);
      setDiscountError(result.message || 'Code niet meer geldig voor dit bedrag');
      setDiscountMessage(null);
    }
  } catch (error) {
    console.error('Error re-validating discount code:', error);
    setDiscountAmount(0);
    setDiscountCodeId(null);
    setDiscountError('Korting kon niet opnieuw worden gevalideerd. Controleer de code opnieuw.');
    setDiscountMessage(null);
  } finally {
    setIsValidating(false);
  }
}

interface ApplyParams extends RevalidateParams {
  setLastValidatedCode: (code: string | null) => void;
}

async function applyDiscountCode(params: ApplyParams): Promise<void> {
  const {
    code,
    organisationId,
    tripId,
    subTotal,
    paxCount,
    setIsValidating,
    setDiscountAmount,
    setDiscountCodeId,
    setDiscountMessage,
    setDiscountError,
    setLastValidatedSubtotal,
    setLastValidatedPaxCount,
    setLastValidatedCode,
  } = params;

  setIsValidating(true);
  setDiscountError(null);
  setDiscountMessage(null);

  try {
    const result = await validateDiscountCode(code, organisationId, tripId, subTotal, paxCount);

    if (result.success) {
      setDiscountAmount(result.discountAmount);
      setDiscountCodeId(result.codeId || null);
      setDiscountMessage(result.message || 'Korting toegepast');
      setDiscountError(null);
      setLastValidatedSubtotal(subTotal);
      setLastValidatedPaxCount(paxCount);
      setLastValidatedCode(code);
    } else {
      setDiscountAmount(0);
      setDiscountCodeId(null);
      setDiscountError(result.message || 'Code niet geldig');
      setDiscountMessage(null);
      setLastValidatedCode(null);
    }
  } catch (error) {
    console.error('Error validating discount code:', error);
    setDiscountAmount(0);
    setDiscountCodeId(null);
    setDiscountError('Er is een fout opgetreden bij het valideren van de code');
    setDiscountMessage(null);
  } finally {
    setIsValidating(false);
  }
}
