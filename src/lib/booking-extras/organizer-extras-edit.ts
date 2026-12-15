import {
  buildAssignmentPayloads,
  buildInitialQuantities,
  extractExtrasErrorCode,
} from '@/lib/booking-extras/extras-assignment';
import { API_ERROR_CODES } from '@/lib/helpers/api-error';
import { hasTripDeparted } from '@/lib/helpers/trip-departure';

import type {
  BookedExtraAssignment,
  ExtraAssignmentPayload,
  ExtraQuantities,
} from '@/lib/booking-extras/extras-assignment';

export const EXTRAS_SAVED_MESSAGE = 'De verdeling van de extra’s is opgeslagen.';
export const EXTRAS_FALLBACK_ERROR = 'Opslaan van de extra’s is mislukt. Probeer het opnieuw.';

/** The organiser edits until the trip's start date (Europe/Amsterdam); the backend enforces it too. */
export function isExtrasEditLocked(
  tripStartDate: string | null | undefined,
  now: Date = new Date(),
): boolean {
  return hasTripDeparted(tripStartDate, now);
}

/** Dutch message for a PostgREST error message from the extras RPC. */
export function organizerExtrasErrorMessage(rpcMessage: string | undefined): string {
  const code = extractExtrasErrorCode(rpcMessage);
  return code ? API_ERROR_CODES[code].message : EXTRAS_FALLBACK_ERROR;
}

/** Codes of the extras whose entered quantities differ from what is stored. */
export function findChangedExtras(
  extras: BookedExtraAssignment[],
  quantities: ExtraQuantities,
): string[] {
  const initial = buildAssignmentPayloads(extras, buildInitialQuantities(extras));
  const current = buildAssignmentPayloads(extras, quantities);
  return current
    .filter((payload, index) => !sameAssignments(payload, initial[index]))
    .map((payload) => payload.extra_code);
}

function sameAssignments(first: ExtraAssignmentPayload, second: ExtraAssignmentPayload): boolean {
  const toKey = (payload: ExtraAssignmentPayload) =>
    payload.assignments
      .map((entry) => `${entry.booking_pilgrim_id}:${entry.quantity}`)
      .sort()
      .join('|');
  return toKey(first) === toKey(second);
}
