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

  describe('Dutch error messages', () => {
    function messagesFor(overrides: Record<string, string>): string[] {
      const result = csvBookingRowSchema.safeParse(baseRow(overrides));
      return result.success ? [] : result.error.issues.map((issue) => issue.message);
    }

    it('names an invalid e-mail address', () => {
      expect(messagesFor({ pilgrim_email: 'geen-email' })).toEqual([
        'pilgrim_email is geen geldig e-mailadres',
      ]);
    });

    it('names an empty required column', () => {
      expect(messagesFor({ pilgrim_first_name: '' })).toEqual(['pilgrim_first_name is verplicht']);
      expect(messagesFor({ pilgrim_birthdate: '' })).toEqual(['pilgrim_birthdate is verplicht']);
      expect(messagesFor({ pilgrim_address: '' })).toEqual(['pilgrim_address is verplicht']);
    });

    it('reports a column missing from the file as verplicht, not as an invalid type', () => {
      const { pilgrim_birthdate: _omitted, ...withoutBirthdate } = baseRow();
      const result = csvBookingRowSchema.safeParse(withoutBirthdate);
      expect(result.success ? [] : result.error.issues.map((issue) => issue.message)).toEqual([
        'pilgrim_birthdate is verplicht',
      ]);
    });

    it('names the allowed payment methods', () => {
      expect(messagesFor({ payment_method: 'contant' })).toEqual([
        'payment_method moet een van deze waarden zijn: full, deposit',
      ]);
    });

    it('explains the other format errors in Dutch', () => {
      expect(messagesFor({ pilgrim_birthdate: '01/15/1980' })).toEqual([
        'pilgrim_birthdate moet het formaat JJJJ-MM-DD hebben',
      ]);
      expect(messagesFor({ trip_id: 'abc' })).toEqual(['trip_id is geen geldige UUID']);
      expect(messagesFor({ room_type_count_id: 'abc' })).toEqual([
        'room_type_count_id is geen geldige UUID',
      ]);
      expect(messagesFor({ pilgrim_gender: 'x' })).toEqual([
        'pilgrim_gender moet een van deze waarden zijn: male, female',
      ]);
      expect(messagesFor({ total_amount: 'veel' })).toEqual(['total_amount moet een getal zijn']);
    });
  });
});
