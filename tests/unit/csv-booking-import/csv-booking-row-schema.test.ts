import { describe, expect, it } from 'vitest';

import { csvBookingRowSchema } from '@/lib/services/import/csv-booking-row-schema';

function baseRow(overrides: Record<string, string> = {}) {
  return {
    booking_reference: 'BK001',
    trip_id: '123e4567-e89b-42d3-a456-426614174000',
    pilgrim_first_name: 'Ahmed',
    pilgrim_last_name: 'Ali',
    pilgrim_email: 'ahmed@example.com',
    room_type_count_id: '123e4567-e89b-42d3-a456-426614174001',
    room_type_label: '2-persoons',
    payment_method: 'full',
    ...overrides,
  };
}

describe('csvBookingRowSchema', () => {
  it('accepts a minimal valid row', () => {
    expect(csvBookingRowSchema.safeParse(baseRow()).success).toBe(true);
  });

  it('rejects invalid email', () => {
    const result = csvBookingRowSchema.safeParse(baseRow({ pilgrim_email: 'not-an-email' }));
    expect(result.success).toBe(false);
  });

  it('rejects non-UUID trip_id', () => {
    const result = csvBookingRowSchema.safeParse(baseRow({ trip_id: 'not-a-uuid' }));
    expect(result.success).toBe(false);
  });

  it('rejects bad birthdate format', () => {
    const result = csvBookingRowSchema.safeParse(baseRow({ pilgrim_birthdate: '01/15/1980' }));
    expect(result.success).toBe(false);
  });

  it('accepts ISO birthdate', () => {
    expect(
      csvBookingRowSchema.safeParse(baseRow({ pilgrim_birthdate: '1980-01-15' })).success,
    ).toBe(true);
  });

  it('rejects unknown payment_method', () => {
    expect(csvBookingRowSchema.safeParse(baseRow({ payment_method: 'cash' })).success).toBe(false);
  });

  it('treats empty optional fields as undefined', () => {
    const result = csvBookingRowSchema.safeParse(
      baseRow({ pilgrim_phone: '', pilgrim_birthdate: '', total_amount: '' }),
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.pilgrim_phone).toBeUndefined();
      expect(result.data.pilgrim_birthdate).toBeUndefined();
    }
  });
});
