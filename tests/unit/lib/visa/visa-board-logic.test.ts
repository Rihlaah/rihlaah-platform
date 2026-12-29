/* eslint-disable no-magic-numbers -- literal dates and counts are the test fixtures */
import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import {
  applyPendingMoves,
  compareVisaCards,
  filterBoardRows,
  getApprovedVisaSummary,
  getPreviousRejectionLabel,
  getVisaAlertIssueText,
  getVisaCardMessage,
  groupBoardRowsByTrip,
  isAttentionCard,
  isTripUrgent,
  pilgrimFullName,
} from '@/lib/visa/visa-board-logic';

import type { VisaBoardRow } from '@/lib/types/visa-board';

const TODAY = new Date(2026, 2, 10); // 10 March 2026, local midnight

function makeRow(overrides: Partial<VisaBoardRow> = {}): VisaBoardRow {
  return {
    trip_id: 'trip-a',
    trip_name: 'Umrah April',
    trip_start_date: '2026-04-01',
    trip_end_date: '2026-04-20',
    organization_id: 'org-1',
    trip_pilgrim_id: 'tp-1',
    pilgrim_id: 'p-1',
    first_name: 'Ahmed',
    last_name: 'Bakker',
    visa_status: 'to_request',
    visa_requested_at: null,
    visa_status_changed_at: null,
    linked_visa_id: null,
    linked_visa_expiry_date: null,
    linked_visa_number: null,
    linked_visa_document_id: null,
    candidate_visa_id: null,
    candidate_visa_expiry_date: null,
    candidate_visa_number: null,
    candidate_visa_document_id: null,
    latest_visa_expiry_date: null,
    previous_rejection_trip_name: null,
    previous_rejection_at: null,
    board_column: 'to_request',
    hint_code: null,
    document_missing: false,
    ...overrides,
  };
}

const requestedRow = makeRow({
  visa_status: 'requested',
  board_column: 'requested',
  visa_requested_at: '2026-03-05T12:00:00Z',
});
const approvedRow = makeRow({
  visa_status: 'approved',
  board_column: 'approved',
  linked_visa_id: 'v-1',
  linked_visa_expiry_date: '2026-06-30',
  linked_visa_number: 'NL123',
  linked_visa_document_id: 'doc-1',
});
const approvedWithoutDocument = makeRow({
  ...approvedRow,
  linked_visa_document_id: null,
  document_missing: true,
});
const noLongerCoversRow = makeRow({
  visa_status: 'approved',
  hint_code: 'visa_no_longer_covers',
  linked_visa_expiry_date: '2026-04-10',
});
const rejectedRow = makeRow({
  visa_status: 'rejected',
  hint_code: 'rejected',
  visa_status_changed_at: '2026-03-02T12:00:00Z',
});
const candidateRow = makeRow({
  hint_code: 'candidate_visa',
  candidate_visa_expiry_date: '2026-05-01',
});
const expiresDuringTripRow = makeRow({
  hint_code: 'previous_visa_expires_during_trip',
  latest_visa_expiry_date: '2026-04-20',
});
const previousExpiredRow = makeRow({
  hint_code: 'previous_visa_expired',
  latest_visa_expiry_date: '2025-12-31',
});

describe('getVisaCardMessage in Arabic (card #703)', () => {
  it('keeps the date of a hint one left-to-right run', async () => {
    const text = { translate: await translatorFor('ar', 'bookings.visa'), locale: 'ar' as const };

    expect(getVisaCardMessage(rejectedRow, TODAY, text)?.text).toContain('\u206602-03-2026\u2069');
  });
});

describe('getVisaCardMessage', () => {
  it.each([
    [requestedRow, { kind: 'neutral', text: 'Aangevraagd sinds 5 dagen' }],
    [
      makeRow({ ...requestedRow, visa_requested_at: null }),
      { kind: 'neutral', text: 'Aangevraagd' },
    ],
    [approvedRow, null],
    [approvedWithoutDocument, { kind: 'warning', text: 'Geen visumdocument' }],
    [
      noLongerCoversRow,
      { kind: 'warning', text: 'Visum dekt de reis niet meer (verloopt 10-04-2026)' },
    ],
    [rejectedRow, { kind: 'critical', text: 'Afgewezen op 02-03-2026' }],
    [
      candidateRow,
      {
        kind: 'info',
        text: 'Mogelijk geldig visum t/m 01-05-2026 — valideer de datum en controleer het document',
      },
    ],
    [
      expiresDuringTripRow,
      { kind: 'warning', text: 'Vorig visum verloopt tijdens de reis (20-04-2026)' },
    ],
    [previousExpiredRow, { kind: 'neutral', text: 'Laatste visum verlopen op 31-12-2025' }],
    [makeRow(), null],
  ])('case %#', (row, expected) => {
    expect(getVisaCardMessage(row, TODAY)).toEqual(expected);
  });
});

describe('getApprovedVisaSummary', () => {
  it('summarizes an approved card', () => {
    expect(getApprovedVisaSummary(approvedRow)).toEqual({
      validUntil: '30-06-2026',
      visaNumber: 'NL123',
      documentId: 'doc-1',
    });
  });

  it('returns null outside the approved column', () => {
    expect(getApprovedVisaSummary(requestedRow)).toBeNull();
  });
});

describe('getPreviousRejectionLabel', () => {
  const rejection = {
    previous_rejection_trip_name: 'Hajj 2025',
    previous_rejection_at: '2025-03-15T12:00:00Z',
  };

  it('labels open cards with an earlier rejection', () => {
    const expected = 'Eerder afgewezen — reis Hajj 2025, maart 2025';
    expect(getPreviousRejectionLabel(makeRow(rejection))).toBe(expected);
    expect(getPreviousRejectionLabel(makeRow({ ...requestedRow, ...rejection }))).toBe(expected);
  });

  it('returns null for approved cards or missing fields', () => {
    expect(getPreviousRejectionLabel(makeRow({ ...approvedRow, ...rejection }))).toBeNull();
    expect(getPreviousRejectionLabel(makeRow())).toBeNull();
  });
});

describe('isAttentionCard', () => {
  it('flags info, warning and critical cards', () => {
    expect(isAttentionCard(candidateRow, TODAY)).toBe(true);
    expect(isAttentionCard(approvedWithoutDocument, TODAY)).toBe(true);
    expect(isAttentionCard(rejectedRow, TODAY)).toBe(true);
  });

  it('ignores neutral and silent cards', () => {
    expect(isAttentionCard(requestedRow, TODAY)).toBe(false);
    expect(isAttentionCard(previousExpiredRow, TODAY)).toBe(false);
    expect(isAttentionCard(makeRow(), TODAY)).toBe(false);
  });
});

describe('compareVisaCards', () => {
  it('orders warning/critical, then info, then the rest, then by name', () => {
    const plainZ = makeRow({ trip_pilgrim_id: 'z', last_name: 'Zeeman' });
    const plainA = makeRow({ trip_pilgrim_id: 'a', last_name: 'Aydin', first_name: 'Sara' });
    const plainA2 = makeRow({ trip_pilgrim_id: 'a2', last_name: 'Aydin', first_name: 'Ali' });
    const sorted = [plainZ, candidateRow, plainA, rejectedRow, plainA2, expiresDuringTripRow]
      .sort((first, second) => compareVisaCards(first, second, TODAY))
      .map((row) => row.hint_code ?? `${row.last_name} ${row.first_name}`);
    expect(sorted).toEqual([
      'rejected',
      'previous_visa_expires_during_trip',
      'candidate_visa',
      'Aydin Ali',
      'Aydin Sara',
      'Zeeman Ahmed',
    ]);
  });
});

describe('groupBoardRowsByTrip', () => {
  it('groups per trip sorted by start date, with counts and approved share', () => {
    const laterTrip = makeRow({
      trip_id: 'trip-b',
      trip_name: 'Hajj',
      trip_start_date: '2026-05-20',
    });
    const trips = groupBoardRowsByTrip(
      [laterTrip, makeRow(), requestedRow, approvedRow, candidateRow],
      TODAY,
    );
    expect(trips.map((trip) => trip.tripId)).toEqual(['trip-a', 'trip-b']);
    expect(trips[0].counts).toEqual({ to_request: 2, requested: 1, approved: 1 });
    expect(trips[0].total).toBe(4);
    expect(trips[0].approvedShare).toBe(0.25);
    expect(trips[0].columns.to_request[0]).toBe(candidateRow);
    expect(trips[1].approvedShare).toBe(0);
  });

  it('breaks start-date ties by trip name and returns [] for no rows', () => {
    const beta = makeRow({ trip_id: 'beta', trip_name: 'Beta' });
    const alpha = makeRow({ trip_id: 'alpha', trip_name: 'Alpha' });
    expect(groupBoardRowsByTrip([beta, alpha], TODAY).map((trip) => trip.tripId)).toEqual([
      'alpha',
      'beta',
    ]);
    expect(groupBoardRowsByTrip([], TODAY)).toEqual([]);
  });
});

describe('isTripUrgent', () => {
  function tripStarting(startDate: string, rows: VisaBoardRow[]) {
    return groupBoardRowsByTrip(
      rows.map((row) => ({ ...row, trip_start_date: startDate })),
      TODAY,
    )[0];
  }

  it.each([
    ['2026-03-10', false],
    ['2026-03-11', true],
    ['2026-03-24', true],
    ['2026-03-25', false],
  ])('start %s with open cards → %s', (startDate, expected) => {
    expect(isTripUrgent(tripStarting(startDate, [makeRow()]), TODAY)).toBe(expected);
  });

  it('is not urgent when every pilgrim is approved', () => {
    expect(isTripUrgent(tripStarting('2026-03-11', [approvedRow]), TODAY)).toBe(false);
  });
});

describe('pilgrimFullName and filterBoardRows', () => {
  const rows = [
    makeRow({ trip_pilgrim_id: '1', first_name: 'Zoë', last_name: 'Çelik' }),
    makeRow({ ...candidateRow, trip_pilgrim_id: '2', first_name: 'Omar', last_name: 'Bakker' }),
    makeRow({ trip_pilgrim_id: '3', first_name: ' Fatima ', last_name: 'el Amrani' }),
  ];

  it('joins and trims the name', () => {
    expect(pilgrimFullName(rows[2])).toBe('Fatima el Amrani');
    expect(pilgrimFullName(makeRow({ first_name: '', last_name: 'Bakker' }))).toBe('Bakker');
  });

  it('searches case- and diacritic-insensitively', () => {
    const result = filterBoardRows(rows, { search: 'zoe CELIK', attentionOnly: false }, TODAY);
    expect(result.map((row) => row.trip_pilgrim_id)).toEqual(['1']);
  });

  it('keeps everything for an empty search and filters attention cards', () => {
    expect(filterBoardRows(rows, { search: '  ', attentionOnly: false }, TODAY)).toHaveLength(3);
    const attention = filterBoardRows(rows, { search: '', attentionOnly: true }, TODAY);
    expect(attention.map((row) => row.trip_pilgrim_id)).toEqual(['2']);
  });
});

describe('getVisaAlertIssueText', () => {
  it.each([
    [approvedRow, null],
    [approvedWithoutDocument, 'Visumdocument ontbreekt'],
    [requestedRow, 'Visum aangevraagd, nog niet goedgekeurd'],
    [candidateRow, 'Mogelijk geldig visum t/m 01-05-2026 nog niet gevalideerd'],
    [expiresDuringTripRow, 'Vorig visum verloopt tijdens de reis (20-04-2026)'],
    [noLongerCoversRow, 'Goedgekeurd visum dekt de reis niet meer (verloopt 10-04-2026)'],
    [rejectedRow, 'Visum afgewezen'],
    [previousExpiredRow, 'Visum nog niet aangevraagd'],
    [makeRow(), 'Visum nog niet aangevraagd'],
  ])('case %#', (row, expected) => {
    expect(getVisaAlertIssueText(row)).toBe(expected);
  });
});

describe('applyPendingMoves', () => {
  it('shows a pending row in its target column and keeps its stored status', () => {
    const [moved, untouched] = applyPendingMoves(
      [makeRow({ trip_pilgrim_id: 'tp-1' }), makeRow({ trip_pilgrim_id: 'tp-2' })],
      { 'tp-1': 'requested' },
    );
    expect(moved.board_column).toBe('requested');
    expect(moved.visa_status).toBe('to_request');
    expect(untouched.board_column).toBe('to_request');
  });

  it('returns the same row objects when nothing is pending', () => {
    const row = makeRow();
    expect(applyPendingMoves([row], {})[0]).toBe(row);
  });
});
