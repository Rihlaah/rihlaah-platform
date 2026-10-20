import { describe, expect, it } from 'vitest';

import { CsvParseError, parseBookingCsv } from '@/lib/services/import/csv-booking-parser';

const VALID_HEADER =
  'booking_reference,trip_id,pilgrim_first_name,pilgrim_last_name,pilgrim_email,room_type_count_id,room_type_label,payment_method';

const VALID_ROW =
  'BK001,00000000-0000-0000-0000-000000000001,Ahmed,Ali,ahmed@example.com,00000000-0000-0000-0000-000000000002,2-persoons,full';

function buildCsv(rows: string[], header: string = VALID_HEADER): Buffer {
  return Buffer.from([header, ...rows].join('\n'));
}

describe('parseBookingCsv', () => {
  it('parses a minimal valid CSV', () => {
    const result = parseBookingCsv(buildCsv([VALID_ROW]));
    expect(result).toHaveLength(1);
    expect(result[0].values.booking_reference).toBe('BK001');
    expect(result[0].rowNumber).toBe(2);
  });

  it('strips UTF-8 BOM', () => {
    const csv = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), buildCsv([VALID_ROW])]);
    const result = parseBookingCsv(csv);
    expect(result[0].values.booking_reference).toBe('BK001');
  });

  it('trims whitespace from values', () => {
    const padded =
      ' BK001 , 00000000-0000-0000-0000-000000000001 , Ahmed , Ali , ahmed@example.com , 00000000-0000-0000-0000-000000000002 , 2-persoons , full ';
    const result = parseBookingCsv(buildCsv([padded]));
    expect(result[0].values.booking_reference).toBe('BK001');
    expect(result[0].values.pilgrim_first_name).toBe('Ahmed');
  });

  it('throws CsvParseError when required headers are missing', () => {
    const badHeader = 'booking_reference,trip_id';
    expect(() => parseBookingCsv(buildCsv([VALID_ROW], badHeader))).toThrow(CsvParseError);
  });

  it('skips empty lines', () => {
    const result = parseBookingCsv(buildCsv([VALID_ROW, '', VALID_ROW]));
    expect(result).toHaveLength(2);
  });

  function parseError(buffer: Buffer): string {
    try {
      parseBookingCsv(buffer);
    } catch (error) {
      return (error as Error).message;
    }
    return '';
  }

  it('names the missing required columns in Dutch', () => {
    const badHeader = 'booking_reference,trip_id';
    expect(parseError(buildCsv([VALID_ROW], badHeader))).toBe(
      'Ontbrekende verplichte kolommen: pilgrim_first_name, pilgrim_last_name, pilgrim_email, room_type_count_id, room_type_label, payment_method',
    );
  });

  it('refuses an empty file', () => {
    expect(parseError(Buffer.from(''))).toBe('Het bestand is leeg');
    expect(parseError(Buffer.from('  \n\n'))).toBe('Het bestand is leeg');
  });

  it('refuses a file that only holds the header', () => {
    expect(parseError(buildCsv([]))).toBe('Het bestand bevat alleen een koptekst');
  });
});
