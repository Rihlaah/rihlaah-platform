'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  classifyRefundResponse,
  type RefundCreditOutcome,
  type RefundCreditRequest,
} from '@/lib/booking-refund/refund-credit-response';
import { DUTCH_REFUND_TEXT } from '@/lib/booking-refund/refund-text';
import { appLocaleHeaders } from '@/lib/i18n/browser-locale';
import { withFunctionRegion } from '@/lib/supabase/function-region';

import {
  BOOKING_WRITE_CASCADE,
  buildSupabaseBaseUrl,
  fetchAccessToken,
  invalidateRoots,
} from './useBookings';

/**
 * Card #648: the organizer calls `booking-refund-credit` (ticket 11) straight from the
 * browser with their session token, like `cancel-booking`.
 * #650: no X-Organization-Id header (the function's CORS does not allow it and the
 * browser blocks the call); the organization travels as `organization_id` in the body.
 */

function refundHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
}

async function readBody(response: Response): Promise<Record<string, unknown> | null> {
  const body = await response.json().catch(() => null);
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
}

export async function submitRefundCredit(
  request: RefundCreditRequest,
): Promise<RefundCreditOutcome> {
  try {
    const accessToken = await fetchAccessToken();
    const url = withFunctionRegion(`${buildSupabaseBaseUrl()}/functions/v1/booking-refund-credit`);
    const response = await fetch(url, {
      method: 'POST',
      headers: { ...refundHeaders(accessToken), ...appLocaleHeaders() },
      body: JSON.stringify(request),
    });
    return classifyRefundResponse(response, await readBody(response));
  } catch {
    return { kind: 'unreachable' };
  }
}

/** Refund a credit; a success or partial failure refetches the booking, invoices and lists. */
export function useRefundCredit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: RefundCreditRequest) => submitRefundCredit(request),
    onSuccess: (outcome) =>
      outcome.kind === 'success' || outcome.kind === 'partial'
        ? invalidateRoots(queryClient, BOOKING_WRITE_CASCADE)
        : undefined,
  });
}

export const REFUND_UNREACHABLE_TEXT = DUTCH_REFUND_TEXT.translate('messages.unreachable');
