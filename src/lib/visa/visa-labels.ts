/**
 * The single home of every Dutch visa string (card #291) plus the mapping of
 * visa RPC error codes to user-facing messages.
 */
import { VISA_RPC_ERROR_CODES } from '@/lib/types/visa-board';

import type { BoardColumn, VisaRpcErrorCode, VisaStatus } from '@/lib/types/visa-board';

export const VISA_COLUMN_LABELS: Record<BoardColumn, string> = {
  to_request: 'Aan te vragen',
  requested: 'Aangevraagd',
  approved: 'Goedgekeurd',
};

export const VISA_STATUS_LABELS: Record<VisaStatus, string> = {
  ...VISA_COLUMN_LABELS,
  rejected: 'Afgewezen',
};

export const VISA_RPC_ERROR_MESSAGES: Record<VisaRpcErrorCode, string> = {
  NOT_AUTHORIZED: 'Je hebt geen toegang tot deze pelgrim of reis.',
  VISA_STATUS_CHANGED_ELSEWHERE: 'Deze pelgrim is intussen door iemand anders gewijzigd.',
  VISA_DOES_NOT_COVER_TRIP: 'Het visum moet geldig zijn tot na de terugreis.',
  VISA_BELONGS_TO_OTHER_PILGRIM: 'Dit visum hoort bij een andere pelgrim.',
  DOCUMENT_INVALID: 'Het gekozen document is geen visumdocument van deze pelgrim.',
  INVALID_STATUS: 'Ongeldige visumstatus.',
  VISA_NOT_FOUND: 'Het visum is niet gevonden.',
  VISA_LINKED_TO_APPROVED_TRIP: 'Dit visum is gekoppeld aan een goedgekeurde reis.',
};

export const VISA_GENERIC_ERROR_MESSAGE =
  'Het bijwerken van het visum is mislukt. Probeer het later opnieuw.';

export const VISA_ALERT_TITLE = 'Visum ontbreekt of ongeldig';
export const VISA_START_ALERT_TITLE = 'Visum aanvraag starten';
export const VISA_ALERT_CATEGORY = 'documentation';
export const VISA_DOCUMENT_TYPE = 'visum';
export const VISA_BOARD_PATH = '/dashboard/organisator/visumbord';

/** Postgres SQLSTATE for a foreign-key violation (visa still linked to a trip). */
const FOREIGN_KEY_VIOLATION_SQLSTATE = '23503';

export function buildVisaBoardTripUrl(tripId: string, pilgrimId?: string): string {
  const pilgrimParam = pilgrimId ? `&pilgrim=${pilgrimId}` : '';
  return `${VISA_BOARD_PATH}?trip=${tripId}${pilgrimParam}`;
}

function findVisaRpcErrorCode(rawMessage: string): VisaRpcErrorCode | null {
  return VISA_RPC_ERROR_CODES.find((code) => rawMessage.includes(code)) ?? null;
}

/** A visa RPC failure whose `message` is already user-facing Dutch text. */
export class VisaRpcError extends Error {
  readonly code: VisaRpcErrorCode | null;

  constructor(rawMessage: string) {
    const code = findVisaRpcErrorCode(rawMessage);
    super(code ? VISA_RPC_ERROR_MESSAGES[code] : VISA_GENERIC_ERROR_MESSAGE);
    this.name = 'VisaRpcError';
    this.code = code;
  }
}

/** Converts a PostgREST error (or any Error) into a `VisaRpcError`. */
export function toVisaRpcError(error: { message?: string; code?: string } | Error): VisaRpcError {
  if (error instanceof VisaRpcError) {
    return error;
  }
  if ('code' in error && error.code === FOREIGN_KEY_VIOLATION_SQLSTATE) {
    return new VisaRpcError('VISA_LINKED_TO_APPROVED_TRIP');
  }
  return new VisaRpcError(error.message ?? '');
}
