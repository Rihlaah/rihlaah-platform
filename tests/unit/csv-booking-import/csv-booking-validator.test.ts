import { describe, expect, it } from 'vitest';

import { validateGroups } from '@/lib/services/import/csv-booking-validator';

import type { BookingGroup } from '@/lib/services/import/csv-booking-grouper';
import type { ValidatedCsvBookingRow } from '@/lib/services/import/csv-booking-row-schema';

function row(email: string): ValidatedCsvBookingRow {
  return {
    booking_reference: 'BK001',
    trip_id: '00000000-0000-0000-0000-000000000001',
    pilgrim_first_name: 'A',
    pilgrim_last_name: 'B',
    pilgrim_email: email,
    room_type_count_id: '00000000-0000-0000-0000-000000000002',
    room_type_label: '2-persoons',
    payment_method: 'full',
  } as ValidatedCsvBookingRow;
}

function group(emails: string[]): BookingGroup {
  return {
    reference: 'BK001',
    tripId: '00000000-0000-0000-0000-000000000001',
    paymentMethod: 'full',
    rows: emails.map((email, index) => ({ rowNumber: index + 2, row: row(email) })),
  };
}

describe('validateGroups', () => {
  it('returns no issues for a healthy group', () => {
    const issues = validateGroups([group(['a@example.com', 'b@example.com'])]);
    expect(issues).toEqual([]);
  });

  it('flags duplicate emails within a group', () => {
    const issues = validateGroups([group(['a@example.com', 'a@example.com'])]);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toMatch(/Dubbel e-mailadres/);
  });

  it('flags empty groups', () => {
    const issues = validateGroups([group([])]);
    expect(issues.some((issue) => issue.message.includes('geen pelgrimrijen'))).toBe(true);
  });

  it('treats case-insensitive duplicates as duplicates', () => {
    const issues = validateGroups([group(['A@Example.com', 'a@example.com'])]);
    expect(issues).toHaveLength(1);
  });
});
