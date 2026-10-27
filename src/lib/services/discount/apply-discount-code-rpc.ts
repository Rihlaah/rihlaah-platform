import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { DiscountRefusalCode } from './discount-validation-orchestrator';

// Card #297 (#437/#447, contract §C.3): ONE database function decides and
// prices a promo code, for the booking page's "Toepassen" and for booking
// create alike. rpc_create_booking_with_pilgrims resolves the same code
// through the same function and claims a use atomically.

const APPLY_DISCOUNT_RPC = 'fn_apply_discount_code';
const CENTS_PER_EURO = 100;

// Legacy RAISE names still map onto the three §B refusals.
const RPC_REFUSALS: Record<string, DiscountRefusalCode> = {
  DISCOUNT_INVALID: 'DISCOUNT_INVALID',
  DISCOUNT_NOT_FOUND: 'DISCOUNT_INVALID',
  DISCOUNT_INACTIVE: 'DISCOUNT_INVALID',
  DISCOUNT_EXPIRED: 'DISCOUNT_EXPIRED',
  DISCOUNT_EXHAUSTED: 'DISCOUNT_EXHAUSTED',
  DISCOUNT_LIMIT_REACHED: 'DISCOUNT_EXHAUSTED',
};

export interface ApplyDiscountCodeInput {
  organizationId: string;
  tripId: string;
  code: string;
  subtotalAmount: number;
  paxCount: number;
}

export interface AppliedDiscountCode {
  codeId: string;
  code: string;
  amount: number;
}

export type DiscountCodeDecision =
  | { status: 'applied'; discount: AppliedDiscountCode }
  | { status: 'refused'; refusal: DiscountRefusalCode };

interface ApplyDiscountRow {
  discount_code_id: string;
  discount_amount_cents: number | string;
  code: string;
}

export function discountRefusalFromMessage(
  message: string | null | undefined,
): DiscountRefusalCode | null {
  const leadingCode = /^[A-Z][A-Z_]+/.exec((message ?? '').trim())?.[0] ?? '';
  return RPC_REFUSALS[leadingCode] ?? null;
}

function toAppliedDiscount(row: ApplyDiscountRow): AppliedDiscountCode {
  return {
    codeId: row.discount_code_id,
    code: row.code,
    amount: Number(row.discount_amount_cents) / CENTS_PER_EURO,
  };
}

function decisionFromRpcError(message: string): DiscountCodeDecision {
  const refusal = discountRefusalFromMessage(message);
  if (!refusal) {
    throw new Error(`fn_apply_discount_code failed: ${message}`);
  }
  return { status: 'refused', refusal };
}

function decisionFromRpcData(data: unknown): DiscountCodeDecision {
  const row = (Array.isArray(data) ? data[0] : data) as ApplyDiscountRow | null;
  if (!row) {
    return { status: 'refused', refusal: 'DISCOUNT_INVALID' };
  }
  return { status: 'applied', discount: toAppliedDiscount(row) };
}

/** Decides a code through fn_apply_discount_code; throws on infrastructure errors only. */
export async function applyDiscountCodeRpc(
  input: ApplyDiscountCodeInput,
): Promise<DiscountCodeDecision> {
  const { data, error } = await getSupabaseAdmin().rpc(APPLY_DISCOUNT_RPC, {
    p_organization_id: input.organizationId,
    p_trip_id: input.tripId,
    p_code: input.code,
    p_subtotal_cents: Math.round(input.subtotalAmount * CENTS_PER_EURO),
    p_pax_count: Math.max(1, input.paxCount),
  });
  return error ? decisionFromRpcError(error.message) : decisionFromRpcData(data);
}
