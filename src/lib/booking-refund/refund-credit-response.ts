import { ONLINE_EXCEEDS_REFUNDABLE_TEXT } from './refund-credit-form';

/**
 * Card #648 / DECISIONS B12: request and answer of the edge function
 * `booking-refund-credit` (ticket 11). Refusals are `{ code, error }` (Dutch `error`).
 */

export interface RefundCreditRequest {
  booking_id: string;
  organization_id: string;
  online_amount: number;
  cash_amount: number;
  retained_amount: number;
  request_id: string;
}

export interface RefundCreditResult {
  online_refunded: number;
  cash_refunded: number;
  retained: number;
  /** Truthy when online refunds are still being processed (count, amount or flag). */
  refunds_pending: boolean;
  invoice_id: string | null;
  credit_note_id: string | null;
}

export type RefundCreditOutcome =
  | { kind: 'success'; result: RefundCreditResult }
  | { kind: 'partial'; result: RefundCreditResult; message: string }
  | { kind: 'refused'; code: string | null; message: string }
  /** No usable answer (network error, 5xx without a body): the same confirm may be retried. */
  | { kind: 'unreachable' };

export const GENERIC_REFUND_ERROR = 'Er is een fout opgetreden. Probeer het later opnieuw.';
const SERVER_ERROR_FROM = 500;

function amountOf(value: unknown): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
}

function idOf(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function isPending(value: unknown): boolean {
  return value === true || amountOf(value) > 0;
}

export function parseRefundResult(body: Record<string, unknown>): RefundCreditResult {
  return {
    online_refunded: amountOf(body.online_refunded),
    cash_refunded: amountOf(body.cash_refunded),
    retained: amountOf(body.retained),
    refunds_pending: isPending(body.refunds_pending),
    invoice_id: idOf(body.invoice_id),
    credit_note_id: idOf(body.credit_note_id),
  };
}

function textOf(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

interface RefusalParts {
  code: string | null;
  message: string | null;
}

function refusalOf(body: Record<string, unknown> | null): RefusalParts {
  return { code: textOf(body?.code), message: textOf(body?.error) };
}

function refusedOutcome({ code, message }: RefusalParts): RefundCreditOutcome {
  const text = code === 'ONLINE_EXCEEDS_REFUNDABLE' ? ONLINE_EXCEEDS_REFUNDABLE_TEXT : message;
  return { kind: 'refused', code, message: text ?? GENERIC_REFUND_ERROR };
}

/** Sorts an HTTP answer (`ok` = 2xx) into success / partial failure / refusal / unreachable. */
export function classifyRefundResponse(
  response: { ok: boolean; status: number },
  body: Record<string, unknown> | null,
): RefundCreditOutcome {
  const refusal = refusalOf(body);
  if (response.ok && body?.success === true) {
    return { kind: 'success', result: parseRefundResult(body) };
  }
  if (refusal.code === 'REFUND_PARTIALLY_FAILED' && body) {
    const message = refusal.message ?? GENERIC_REFUND_ERROR;
    return { kind: 'partial', result: parseRefundResult(body), message };
  }
  const isBlank = !refusal.code && !refusal.message;
  return isBlank && response.status >= SERVER_ERROR_FROM
    ? { kind: 'unreachable' }
    : refusedOutcome(refusal);
}
