import {
  GENERIC_AMENDMENT_ERROR,
  PRICE_CHANGED_TEXT,
  refusalText,
  VERSION_CONFLICT_TEXT,
} from './amendment-copy';

import type { AmendmentIssue } from '@/lib/services/booking/amendment/amendment-types';

/**
 * Card #646 §10: what the apply route (`POST …/amendments`, report-644) answered,
 * in the terms the wizard acts on.
 */

export interface AmendmentResult {
  newTotal: number | null;
  paymentStatus: string | null;
  mailSent: boolean;
  paymentLinkSent: boolean;
  completionLinkSent: boolean;
}

export type ApplyOutcome =
  | { kind: 'success'; result: AmendmentResult }
  | { kind: 'price_changed'; message: string; newTotal: number | null }
  | { kind: 'version_conflict'; message: string }
  | { kind: 'invalid'; message: string; errors: AmendmentIssue[] }
  | { kind: 'unreachable'; message: string }
  | { kind: 'refused'; message: string; code: string | null };

type Body = Record<string, unknown>;

const HTTP_BAD_GATEWAY = 502;
const HTTP_OK_FIRST = 200;
const HTTP_OK_LAST = 299;
const VERSION_CODES = ['VERSION_MISMATCH', 'BOOKING_VERSION_CONFLICT'];

function asRecord(value: unknown): Body {
  return value && typeof value === 'object' ? (value as Body) : {};
}

function numberOrNull(value: unknown): number | null {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

/** The success body of booking-amend: `{ booking, balance, payment_status, payment_link, mail_sent, … }`. */
export function parseAmendmentResult(body: Body): AmendmentResult {
  const booking = asRecord(body.booking);
  const balance = asRecord(body.balance);
  return {
    newTotal: numberOrNull(booking.total_amount) ?? numberOrNull(balance.total_amount),
    paymentStatus: stringOrNull(body.payment_status) ?? stringOrNull(booking.payment_status),
    mailSent: body.mail_sent === true,
    paymentLinkSent: Boolean(body.payment_link),
    completionLinkSent: body.completion_link_sent === true,
  };
}

function issuesOf(body: Body): AmendmentIssue[] {
  return Array.isArray(body.errors) ? (body.errors as AmendmentIssue[]) : [];
}

function refusalOutcome(status: number, body: Body): ApplyOutcome {
  const code = stringOrNull(body.code);
  const serverText = stringOrNull(body.error);
  if (status === HTTP_BAD_GATEWAY) {
    return { kind: 'unreachable', message: serverText ?? GENERIC_AMENDMENT_ERROR };
  }
  if (code === 'PRICE_CHANGED') {
    return {
      kind: 'price_changed',
      message: PRICE_CHANGED_TEXT,
      newTotal: numberOrNull(body.new_total),
    };
  }
  if (code && VERSION_CODES.includes(code)) {
    return { kind: 'version_conflict', message: VERSION_CONFLICT_TEXT };
  }
  if (code === 'AMENDMENT_INVALID') {
    return { kind: 'invalid', message: refusalText(code, serverText), errors: issuesOf(body) };
  }
  return { kind: 'refused', message: refusalText(code, serverText), code };
}

export function classifyApplyResponse(status: number, rawBody: unknown): ApplyOutcome {
  const body = asRecord(rawBody);
  const ok = status >= HTTP_OK_FIRST && status <= HTTP_OK_LAST && body.success !== false;
  return ok
    ? { kind: 'success', result: parseAmendmentResult(body) }
    : refusalOutcome(status, body);
}

/** The outcome tells the page that its booking data may have changed. */
export function outcomeChangesBooking(outcome: ApplyOutcome): boolean {
  return outcome.kind === 'success' || outcome.kind === 'unreachable';
}
