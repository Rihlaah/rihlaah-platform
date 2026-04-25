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

function useDiscountRevalidation(state: InternalDiscountState): void {
  const {
    discountCodeId,
    lastValidatedCode,
    subTotal,
    paxCount,
    lastValidatedSubtotal,
    lastValidatedPaxCount,
    organisationId,
    tripId,
    setIsValidating,
    setDiscountAmount,
    setDiscountCodeId,
    setDiscountMessage,
    setDiscountError,
    setLastValidatedSubtotal,
    setLastValidatedPaxCount,
  } = state;

  useEffect(() => {
    const shouldRevalidate =
      discountCodeId &&
      lastValidatedCode &&
      (subTotal !== lastValidatedSubtotal || paxCount !== lastValidatedPaxCount);

    if (!shouldRevalidate) {
      return;
    }

    revalidateAppliedCode({
      code: lastValidatedCode!,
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
    });
  }, [
    subTotal,
    paxCount,
    discountCodeId,
    lastValidatedSubtotal,
    lastValidatedPaxCount,
    lastValidatedCode,
    organisationId,
    tripId,
    setDiscountAmount,
    setDiscountCodeId,
    setIsValidating,
    setDiscountMessage,
    setDiscountError,
    setLastValidatedSubtotal,
    setLastValidatedPaxCount,
  ]);
}

export function useDiscountValidation(options: DiscountValidationOptions): DiscountValidationState {
  const { organisationId, tripId, subTotal, paxCount } = options;
  const { discountCodeId, setDiscountCodeId, setDiscountAmount } = options;

  const [discountCode, setDiscountCode] = useState<string>('');
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [discountMessage, setDiscountMessage] = useState<string | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [lastValidatedSubtotal, setLastValidatedSubtotal] = useState<number>(0);
  const [lastValidatedPaxCount, setLastValidatedPaxCount] = useState<number>(0);
  const [showDiscountInput, setShowDiscountInput] = useState<boolean>(false);
  const [lastValidatedCode, setLastValidatedCode] = useState<string | null>(null);

  useDiscountRevalidation({
    organisationId,
    tripId,
    subTotal,
    paxCount,
    discountCodeId,
    lastValidatedCode,
    lastValidatedSubtotal,
    lastValidatedPaxCount,
    setIsValidating,
    setDiscountAmount,
    setDiscountCodeId,
    setDiscountMessage,
    setDiscountError,
    setLastValidatedSubtotal,
    setLastValidatedPaxCount,
  });

  const handleApplyDiscount = async () => {
    if (!discountCode.trim()) {
      setDiscountError('Voer een kortingscode in');
      return;
    }

    await applyDiscountCode({
      code: discountCode.trim(),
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
    });
  };

  return {
    discountCode,
    isValidating,
    discountMessage,
    discountError,
    showDiscountInput,
    lastValidatedCode,
    setDiscountCode,
    setDiscountMessage,
    setDiscountError,
    setShowDiscountInput,
    setLastValidatedCode,
    handleApplyDiscount,
  };
}

// ─── Private helpers ──────────────────────────────────────────────────────────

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
