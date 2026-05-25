import { CSV_OPTIONAL_HEADERS, CSV_REQUIRED_HEADERS } from './csv-booking-parser';

const SAMPLE_TRIP_ID = '00000000-0000-0000-0000-000000000001';
const SAMPLE_ROOM_ID = '00000000-0000-0000-0000-000000000002';

const SAMPLE_ROWS: Array<Record<string, string>> = [
  {
    booking_reference: 'BK001',
    trip_id: SAMPLE_TRIP_ID,
    pilgrim_first_name: 'Ahmed',
    pilgrim_last_name: 'Ali',
    pilgrim_email: 'ahmed@example.com',
    pilgrim_phone: '+31611111111',
    pilgrim_gender: 'male',
    pilgrim_birthdate: '1980-01-15',
    pilgrim_address: 'Voorbeeldstraat 1',
    pilgrim_postal_code: '1011AA',
    pilgrim_city: 'Amsterdam',
    pilgrim_country: 'NL',
    room_type_count_id: SAMPLE_ROOM_ID,
    room_type_label: '2-persoons',
    payment_method: 'full',
    extra_codes: '',
    total_amount: '1500.00',
  },
  {
    booking_reference: 'BK001',
    trip_id: SAMPLE_TRIP_ID,
    pilgrim_first_name: 'Fatima',
    pilgrim_last_name: 'Ali',
    pilgrim_email: 'fatima@example.com',
    pilgrim_phone: '+31622222222',
    pilgrim_gender: 'female',
    pilgrim_birthdate: '1982-03-20',
    pilgrim_address: 'Voorbeeldstraat 1',
    pilgrim_postal_code: '1011AA',
    pilgrim_city: 'Amsterdam',
    pilgrim_country: 'NL',
    room_type_count_id: SAMPLE_ROOM_ID,
    room_type_label: '2-persoons',
    payment_method: 'full',
    extra_codes: '',
    total_amount: '',
  },
];

function templateHeaders(): string[] {
  return [...CSV_REQUIRED_HEADERS, ...CSV_OPTIONAL_HEADERS];
}

function rowToCsvLine(headers: string[], row: Record<string, string>): string {
  return headers.map((header) => row[header] ?? '').join(',');
}

export function buildCsvTemplate(): string {
  const headers = templateHeaders();
  const lines = [headers.join(','), ...SAMPLE_ROWS.map((row) => rowToCsvLine(headers, row))];
  return `${lines.join('\n')}\n`;
}
