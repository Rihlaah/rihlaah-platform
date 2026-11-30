'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  type ApplyOutcome,
  classifyApplyResponse,
  outcomeChangesBooking,
} from '@/lib/booking-amendment/amendment-apply-outcome';
import { refusalText } from '@/lib/booking-amendment/amendment-copy';
import { queryKeys } from '@/lib/query-keys';

import { authHeaders, BOOKING_WRITE_CASCADE, fetchAccessToken } from './useBookings';

import type { AmendmentApplyRequest } from '@/lib/services/booking/amendment/amendment-apply-schema';
import type { AmendmentOptions } from '@/lib/services/booking/amendment/amendment-options';
import type { AmendmentPreview } from '@/lib/services/booking/amendment/amendment-preview';

/**
 * Card #646: the three organizer routes the "Boeking wijzigen" wizard talks to.
 * Keys live under the booking's detail key, so a booking refetch also refreshes them.
 */

/** A refused read: `code` from the route's `{ code, error }`, message already Dutch. */
export class AmendmentApiError extends Error {
  constructor(
    message: string,
    public readonly code: string | null,
  ) {
    super(message);
    this.name = 'AmendmentApiError';
  }
}

const amendmentOptionsKey = (bookingId: string, tripId: string | null) =>
  [...queryKeys.bookings.detail(bookingId), 'amendment-options', tripId ?? 'current'] as const;
const amendmentPreviewKey = (bookingId: string, body: string | null) =>
  [...queryKeys.bookings.detail(bookingId), 'amendment-preview', body ?? ''] as const;

const isPreviewQuery = (queryKey: readonly unknown[]) => queryKey.includes('amendment-preview');

function amendmentsUrl(bookingId: string, path = ''): string {
  return `/api/organizer/bookings/${bookingId}/amendments${path}`;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const body = await response.json().catch(() => null);
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

async function amendmentFetch(url: string, init: RequestInit = {}) {
  const accessToken = await fetchAccessToken();
  const response = await fetch(url, { ...init, headers: authHeaders(accessToken) });
  return { status: response.status, ok: response.ok, body: await readJson(response) };
}

function throwRefusal(body: Record<string, unknown>): never {
  const code = typeof body.code === 'string' ? body.code : null;
  const text = typeof body.error === 'string' ? body.error : null;
  throw new AmendmentApiError(refusalText(code, text), code);
}

export async function fetchAmendmentOptions(
  bookingId: string,
  tripId: string | null,
): Promise<AmendmentOptions> {
  const query = tripId ? `?trip_id=${encodeURIComponent(tripId)}` : '';
  const { ok, body } = await amendmentFetch(amendmentsUrl(bookingId, `/options${query}`));
  return ok ? (body as unknown as AmendmentOptions) : throwRefusal(body);
}

export async function fetchAmendmentPreview(
  bookingId: string,
  requestJson: string,
): Promise<AmendmentPreview> {
  const { ok, body } = await amendmentFetch(amendmentsUrl(bookingId, '/preview'), {
    method: 'POST',
    body: requestJson,
  });
  return ok ? (body as unknown as AmendmentPreview) : throwRefusal(body);
}

export async function submitAmendment(
  bookingId: string,
  request: AmendmentApplyRequest,
): Promise<ApplyOutcome> {
  const { status, body } = await amendmentFetch(amendmentsUrl(bookingId), {
    method: 'POST',
    body: JSON.stringify(request),
  });
  return classifyApplyResponse(status, body);
}

const noRetryOnRefusal = (failureCount: number, error: Error) =>
  !(error instanceof AmendmentApiError) && failureCount < 2;

/** Persons, extras, trips and the offer of the current trip (`tripId` null) or a target trip. */
export function useAmendmentOptions(bookingId: string, tripId: string | null, enabled = true) {
  return useQuery({
    queryKey: amendmentOptionsKey(bookingId, tripId),
    queryFn: () => fetchAmendmentOptions(bookingId, tripId),
    enabled,
    retry: noRetryOnRefusal,
    staleTime: 0,
  });
}

/** The preview of a request body (JSON); null = do not preview. */
export function useAmendmentPreview(bookingId: string, requestJson: string | null) {
  return useQuery({
    queryKey: amendmentPreviewKey(bookingId, requestJson),
    queryFn: () => fetchAmendmentPreview(bookingId, requestJson as string),
    enabled: requestJson !== null,
    placeholderData: keepPreviousData,
    retry: noRetryOnRefusal,
    staleTime: 0,
  });
}

/** Applies the amendment; refreshes the booking (and invoices) when it may have changed. */
export function useApplyAmendment(bookingId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: AmendmentApplyRequest) => submitAmendment(bookingId, request),
    onSuccess: (outcome) => {
      // Never refetch the preview of the booking that was just changed: it carries the old version.
      const roots = outcomeChangesBooking(outcome)
        ? BOOKING_WRITE_CASCADE
        : [queryKeys.bookings.detail(bookingId)];
      return Promise.all(
        roots.map((queryKey) =>
          queryClient.invalidateQueries({
            queryKey,
            predicate: (query) => !isPreviewQuery(query.queryKey),
          }),
        ),
      );
    },
  });
}
