import type { ValidatedCsvBookingRow } from './csv-booking-row-schema';

export interface BookingGroupRow {
  rowNumber: number;
  row: ValidatedCsvBookingRow;
}

export interface BookingGroup {
  reference: string;
  tripId: string;
  paymentMethod: 'full' | 'deposit';
  rows: BookingGroupRow[];
}

export class GroupConsistencyError extends Error {
  constructor(
    message: string,
    public readonly reference: string,
  ) {
    super(message);
    this.name = 'GroupConsistencyError';
  }
}

function assertGroupConsistency(group: BookingGroup): void {
  const first = group.rows[0].row;
  for (const { rowNumber, row } of group.rows) {
    if (row.trip_id !== first.trip_id) {
      throw new GroupConsistencyError(
        `Rij ${rowNumber} heeft een andere trip_id dan de eerste rij van boeking "${group.reference}"`,
        group.reference,
      );
    }
    if (row.payment_method !== first.payment_method) {
      throw new GroupConsistencyError(
        `Rij ${rowNumber} heeft een andere payment_method dan de eerste rij van boeking "${group.reference}"`,
        group.reference,
      );
    }
  }
}

function pushRowIntoGroupMap(
  map: Map<string, BookingGroup>,
  rowNumber: number,
  row: ValidatedCsvBookingRow,
): void {
  const existing = map.get(row.booking_reference);
  if (existing) {
    existing.rows.push({ rowNumber, row });
    return;
  }
  map.set(row.booking_reference, {
    reference: row.booking_reference,
    tripId: row.trip_id,
    paymentMethod: row.payment_method,
    rows: [{ rowNumber, row }],
  });
}

export function groupByBookingReference(
  rows: Array<{ rowNumber: number; row: ValidatedCsvBookingRow }>,
): BookingGroup[] {
  const groupMap = new Map<string, BookingGroup>();
  for (const { rowNumber, row } of rows) {
    pushRowIntoGroupMap(groupMap, rowNumber, row);
  }
  const groups = Array.from(groupMap.values());
  groups.forEach(assertGroupConsistency);
  return groups;
}
