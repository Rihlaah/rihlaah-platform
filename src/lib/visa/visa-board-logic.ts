/**
 * Pure board logic over `visa_board` rows (card #291): card messages,
 * ordering, per-trip grouping, filtering and daily-check alert texts.
 * No React, no Supabase.
 */
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { BOARD_COLUMNS } from '@/lib/types/visa-board';

import {
  daysSince,
  formatDateNl,
  formatDaysSinceRequested,
  formatMonthYearNl,
  isWithinUrgencyWindow,
  startOfToday,
} from './visa-dates';
import { DUTCH_VISA_TEXT, type VisaText } from './visa-text';

import type {
  BoardColumn,
  VisaBoardRow,
  VisaBoardTrip,
  VisaCardMessage,
  VisaCardMessageKind,
  VisaHintCode,
} from '@/lib/types/visa-board';

export interface ApprovedVisaSummary {
  validUntil: string;
  visaNumber: string | null;
  documentId: string | null;
}

export interface VisaBoardFilters {
  search: string;
  attentionOnly: boolean;
}

type HintMessageBuilder = (row: VisaBoardRow, text: VisaText) => VisaCardMessage;
type HintIssueBuilder = (row: VisaBoardRow) => string;

const ATTENTION_KINDS: readonly VisaCardMessageKind[] = ['info', 'warning', 'critical'];
const URGENT_RANK = 0;
const INFO_RANK = 1;
const QUIET_RANK = 2;
const DUTCH_LOCALE = 'nl';
const COMBINING_MARKS_PATTERN = /[̀-ͯ]/g;

const HINT_MESSAGES: Record<VisaHintCode, HintMessageBuilder> = {
  visa_no_longer_covers: (row, { translate, locale }) => ({
    kind: 'warning',
    text: translate('hints.visa_no_longer_covers', {
      date: formatDateNl(row.linked_visa_expiry_date, locale),
    }),
  }),
  rejected: (row, { translate, locale }) => ({
    kind: 'critical',
    text: translate('hints.rejected', { date: formatDateNl(row.visa_status_changed_at, locale) }),
  }),
  candidate_visa: (row, { translate, locale }) => ({
    kind: 'info',
    text: translate('hints.candidate_visa', {
      date: formatDateNl(row.candidate_visa_expiry_date, locale),
    }),
  }),
  previous_visa_expires_during_trip: (row, { translate, locale }) => ({
    kind: 'warning',
    text: translate('hints.previous_visa_expires_during_trip', {
      date: formatDateNl(row.latest_visa_expiry_date, locale),
    }),
  }),
  previous_visa_expired: (row, { translate, locale }) => ({
    kind: 'neutral',
    text: translate('hints.previous_visa_expired', {
      date: formatDateNl(row.latest_visa_expiry_date, locale),
    }),
  }),
};

const NOT_YET_REQUESTED_ISSUE = 'Visum nog niet aangevraagd';

const HINT_ISSUES: Record<VisaHintCode, HintIssueBuilder> = {
  candidate_visa: (row) =>
    `Mogelijk geldig visum t/m ${formatDateNl(row.candidate_visa_expiry_date)} nog niet gevalideerd`,
  previous_visa_expires_during_trip: (row) =>
    `Vorig visum verloopt tijdens de reis (${formatDateNl(row.latest_visa_expiry_date)})`,
  visa_no_longer_covers: (row) =>
    `Goedgekeurd visum dekt de reis niet meer (verloopt ${formatDateNl(row.linked_visa_expiry_date)})`,
  rejected: () => 'Visum afgewezen',
  previous_visa_expired: () => NOT_YET_REQUESTED_ISSUE,
};

function getRequestedMessage(row: VisaBoardRow, today: Date, text: VisaText): VisaCardMessage {
  const message = row.visa_requested_at
    ? formatDaysSinceRequested(daysSince(row.visa_requested_at, today), text)
    : text.translate('columns.requested');
  return { kind: 'neutral', text: message };
}

/** The status line shown on a card, or null when the card needs none. */
export function getVisaCardMessage(
  row: VisaBoardRow,
  today: Date = startOfToday(),
  text: VisaText = DUTCH_VISA_TEXT,
): VisaCardMessage | null {
  if (row.board_column === 'requested') {
    return getRequestedMessage(row, today, text);
  }
  if (row.board_column === 'approved') {
    return row.document_missing
      ? { kind: 'warning', text: text.translate('card.noDocument') }
      : null;
  }
  return row.hint_code ? HINT_MESSAGES[row.hint_code](row, text) : null;
}

/** Visa details for an approved card; null for any other column. */
export function getApprovedVisaSummary(row: VisaBoardRow): ApprovedVisaSummary | null {
  if (row.board_column !== 'approved') {
    return null;
  }
  return {
    validUntil: formatDateNl(row.linked_visa_expiry_date),
    visaNumber: row.linked_visa_number,
    documentId: row.linked_visa_document_id,
  };
}

/** "Eerder afgewezen — reis X, maand jaar" for open cards with an earlier rejection. */
export function getPreviousRejectionLabel(
  row: VisaBoardRow,
  text: VisaText = DUTCH_VISA_TEXT,
): string | null {
  if (row.board_column === 'approved') {
    return null;
  }
  if (!row.previous_rejection_trip_name || !row.previous_rejection_at) {
    return null;
  }
  return text.translate('card.previousRejection', {
    trip: isolateLeftToRight(row.previous_rejection_trip_name, text.locale),
    month: formatMonthYearNl(row.previous_rejection_at, text.locale),
  });
}

/** True when the card's message is info, warning or critical. */
export function isAttentionCard(row: VisaBoardRow, today: Date = startOfToday()): boolean {
  const message = getVisaCardMessage(row, today);
  return message !== null && ATTENTION_KINDS.includes(message.kind);
}

function getAttentionRank(row: VisaBoardRow, today: Date): number {
  const kind = getVisaCardMessage(row, today)?.kind;
  if (kind === 'warning' || kind === 'critical') {
    return URGENT_RANK;
  }
  return kind === 'info' ? INFO_RANK : QUIET_RANK;
}

/** Warnings/critical first, then info, then the rest; ties by last, first name. */
export function compareVisaCards(
  first: VisaBoardRow,
  second: VisaBoardRow,
  today: Date = startOfToday(),
): number {
  const rankDifference = getAttentionRank(first, today) - getAttentionRank(second, today);
  if (rankDifference !== 0) {
    return rankDifference;
  }
  return (
    first.last_name.localeCompare(second.last_name, DUTCH_LOCALE) ||
    first.first_name.localeCompare(second.first_name, DUTCH_LOCALE)
  );
}

function createEmptyTrip(row: VisaBoardRow): VisaBoardTrip {
  return {
    tripId: row.trip_id,
    tripName: row.trip_name,
    startDate: row.trip_start_date,
    endDate: row.trip_end_date,
    organizationId: row.organization_id,
    columns: { to_request: [], requested: [], approved: [] },
    counts: { to_request: 0, requested: 0, approved: 0 },
    total: 0,
    approvedShare: 0,
  };
}

function finalizeTrip(trip: VisaBoardTrip, today: Date): VisaBoardTrip {
  for (const column of BOARD_COLUMNS) {
    trip.columns[column].sort((first, second) => compareVisaCards(first, second, today));
    trip.counts[column] = trip.columns[column].length;
  }
  trip.total = BOARD_COLUMNS.reduce((sum, column) => sum + trip.counts[column], 0);
  trip.approvedShare = trip.total === 0 ? 0 : trip.counts.approved / trip.total;
  return trip;
}

function compareTrips(first: VisaBoardTrip, second: VisaBoardTrip): number {
  return (
    first.startDate.localeCompare(second.startDate) ||
    first.tripName.localeCompare(second.tripName, DUTCH_LOCALE)
  );
}

/** One entry per trip (earliest departure first), each column sorted for display. */
export function groupBoardRowsByTrip(
  rows: VisaBoardRow[],
  today: Date = startOfToday(),
): VisaBoardTrip[] {
  const tripsById = new Map<string, VisaBoardTrip>();
  for (const row of rows) {
    const trip = tripsById.get(row.trip_id) ?? createEmptyTrip(row);
    trip.columns[row.board_column].push(row);
    tripsById.set(row.trip_id, trip);
  }
  return [...tripsById.values()].map((trip) => finalizeTrip(trip, today)).sort(compareTrips);
}

/** Departs within the urgency window and still has unapproved pilgrims. */
export function isTripUrgent(trip: VisaBoardTrip, today: Date = startOfToday()): boolean {
  const openCount = trip.counts.to_request + trip.counts.requested;
  return isWithinUrgencyWindow(trip.startDate, today) && openCount > 0;
}

/**
 * Rows with in-flight moves shown in their target column. The stored
 * `visa_status` is kept, so a failed move snaps back on the next render.
 */
export function applyPendingMoves(
  rows: VisaBoardRow[],
  pendingMoves: Partial<Record<string, BoardColumn>>,
): VisaBoardRow[] {
  return rows.map((row) => {
    const target = pendingMoves[row.trip_pilgrim_id];
    return target ? { ...row, board_column: target } : row;
  });
}

/** "First Last", trimmed. */
export function pilgrimFullName(row: VisaBoardRow): string {
  return [row.first_name, row.last_name]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

function normalizeForSearch(value: string): string {
  return value.normalize('NFD').replace(COMBINING_MARKS_PATTERN, '').toLowerCase();
}

/** Case/diacritic-insensitive name search, optionally only attention cards. */
export function filterBoardRows(
  rows: VisaBoardRow[],
  filters: VisaBoardFilters,
  today: Date = startOfToday(),
): VisaBoardRow[] {
  const needle = normalizeForSearch(filters.search.trim());
  return rows.filter(
    (row) =>
      normalizeForSearch(pilgrimFullName(row)).includes(needle) &&
      (!filters.attentionOnly || isAttentionCard(row, today)),
  );
}

/** The daily-check alert line for a pilgrim, or null when the visa is in order. */
export function getVisaAlertIssueText(row: VisaBoardRow): string | null {
  if (row.board_column === 'approved') {
    return row.document_missing ? 'Visumdocument ontbreekt' : null;
  }
  if (row.board_column === 'requested') {
    return 'Visum aangevraagd, nog niet goedgekeurd';
  }
  return row.hint_code ? HINT_ISSUES[row.hint_code](row) : NOT_YET_REQUESTED_ISSUE;
}
