/**
 * Hand-written types for the visa board (card #291): the `visa_board` view,
 * the `pilgrim_visas` table and the two visa RPCs. Column names mirror the
 * database exactly (snake_case); dates are `YYYY-MM-DD`, timestamps ISO strings.
 */

export const VISA_STATUSES = ['to_request', 'requested', 'approved', 'rejected'] as const;
export type VisaStatus = (typeof VISA_STATUSES)[number];

export const BOARD_COLUMNS = ['to_request', 'requested', 'approved'] as const;
export type BoardColumn = (typeof BOARD_COLUMNS)[number];

export type VisaHintCode =
  | 'visa_no_longer_covers'
  | 'rejected'
  | 'candidate_visa'
  | 'previous_visa_expires_during_trip'
  | 'previous_visa_expired';

/** One row of the `visa_board` view: one pilgrim on one upcoming trip. */
export interface VisaBoardRow {
  trip_id: string;
  trip_name: string;
  trip_start_date: string;
  trip_end_date: string;
  organization_id: string;
  trip_pilgrim_id: string;
  pilgrim_id: string;
  first_name: string;
  last_name: string;
  visa_status: VisaStatus;
  visa_requested_at: string | null;
  visa_status_changed_at: string | null;
  linked_visa_id: string | null;
  linked_visa_expiry_date: string | null;
  linked_visa_number: string | null;
  linked_visa_document_id: string | null;
  candidate_visa_id: string | null;
  candidate_visa_expiry_date: string | null;
  candidate_visa_number: string | null;
  candidate_visa_document_id: string | null;
  latest_visa_expiry_date: string | null;
  previous_rejection_trip_name: string | null;
  previous_rejection_at: string | null;
  board_column: BoardColumn;
  hint_code: VisaHintCode | null;
  document_missing: boolean;
}

/** One row of the `pilgrim_visas` table. */
export interface PilgrimVisa {
  id: string;
  organization_id: string;
  pilgrim_id: string;
  expiry_date: string;
  visa_number: string | null;
  document_id: string | null;
  created_at: string;
  created_by: string | null;
  updated_at: string;
}

export const VISA_RPC_ERROR_CODES = [
  'NOT_AUTHORIZED',
  'VISA_STATUS_CHANGED_ELSEWHERE',
  'VISA_DOES_NOT_COVER_TRIP',
  'VISA_BELONGS_TO_OTHER_PILGRIM',
  'DOCUMENT_INVALID',
  'INVALID_STATUS',
  'VISA_NOT_FOUND',
  // Client-side only: Postgres 23503 when deleting a visa linked to a trip.
  'VISA_LINKED_TO_APPROVED_TRIP',
] as const;
export type VisaRpcErrorCode = (typeof VISA_RPC_ERROR_CODES)[number];

export interface SetTripPilgrimVisaStatusInput {
  tripPilgrimId: string;
  status: VisaStatus;
  expectedStatus: VisaStatus;
  visaId?: string | null;
  newExpiryDate?: string | null;
  newVisaNumber?: string | null;
  newDocumentId?: string | null;
}

export interface SavePilgrimVisaInput {
  pilgrimId: string;
  /** Omitted on create: the backend defaults to today + 1 year. Required when updating. */
  expiryDate?: string | null;
  visaNumber?: string | null;
  documentId?: string | null;
  visaId?: string | null;
}

export type VisaCardMessageKind = 'neutral' | 'info' | 'warning' | 'critical';

export interface VisaCardMessage {
  kind: VisaCardMessageKind;
  text: string;
}

/** Board rows of one trip, split per column. */
export interface VisaBoardTrip {
  tripId: string;
  tripName: string;
  startDate: string;
  endDate: string;
  organizationId: string;
  columns: Record<BoardColumn, VisaBoardRow[]>;
  counts: Record<BoardColumn, number>;
  total: number;
  /** Share of approved cards, 0..1; 0 when the trip has no pilgrims. */
  approvedShare: number;
}
