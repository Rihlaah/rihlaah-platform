import { describe, expect, it } from 'vitest';

import { csvBookingRowSchema } from '@/lib/services/import/csv-booking-row-schema';

function baseRow(overrides: Record<string, string> = {}) {
  return {
    booking_reference: 'BK001',
    trip_id: '123e4567-e89b-42d3-a456-426614174000',
    pilgrim_first_name: 'Ahmed',
    pilgrim_last_name: 'Ali',
    pilgrim_email: 'ahmed@example.com',
    pilgrim_birthdate: '1980-01-15',
    pilgrim_address: 'Voorbeeldstraat 1',
    pilgrim_postal_code: '1011AA',
    pilgrim_city: 'Amsterdam',
    room_type_count_id: '123e4567-e89b-42d3-a456-426614174001',
    room_type_label: '2-persoons',
    payment_method: 'full',
    ...overrides,
  };
}

describe('csvBookingRowSchema', () => {
  it('accepts a fully populated valid row', () => {
    expect(csvBookingRowSchema.safeParse(baseRow()).success).toBe(true);
  });

  it('rejects invalid email', () => {
    expect(csvBookingRowSchema.safeParse(baseRow({ pilgrim_email: 'not-an-email' })).success).toBe(
      false,
    );
  });

  it('rejects non-UUID trip_id', () => {
    expect(csvBookingRowSchema.safeParse(baseRow({ trip_id: 'not-a-uuid' })).success).toBe(false);
  });

  it('rejects bad birthdate format', () => {
    expect(
      csvBookingRowSchema.safeParse(baseRow({ pilgrim_birthdate: '01/15/1980' })).success,
    ).toBe(false);
  });

  it('rejects unknown payment_method', () => {
    expect(csvBookingRowSchema.safeParse(baseRow({ payment_method: 'cash' })).success).toBe(false);
  });

  it('requires pilgrim_birthdate', () => {
    expect(csvBookingRowSchema.safeParse(baseRow({ pilgrim_birthdate: '' })).success).toBe(false);
  });

  it('requires pilgrim_address', () => {
    expect(csvBookingRowSchema.safeParse(baseRow({ pilgrim_address: '' })).success).toBe(false);
  });

  it('requires pilgrim_postal_code', () => {
    expect(csvBookingRowSchema.safeParse(baseRow({ pilgrim_postal_code: '' })).success).toBe(false);
  });

  it('requires pilgrim_city', () => {
    expect(csvBookingRowSchema.safeParse(baseRow({ pilgrim_city: '' })).success).toBe(false);
  });

  it('still treats truly optional fields as undefined when empty', () => {
    const result = csvBookingRowSchema.safeParse(
      baseRow({ pilgrim_phone: '', pilgrim_country: '', total_amount: '' }),
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.pilgrim_phone).toBeUndefined();
      expect(result.data.pilgrim_country).toBeUndefined();
    }
  });
});
