import Papa from 'papaparse';

export const CSV_REQUIRED_HEADERS = [
  'booking_reference',
  'trip_id',
  'pilgrim_first_name',
  'pilgrim_last_name',
  'pilgrim_email',
  'room_type_count_id',
  'room_type_label',
  'payment_method',
];

export const CSV_OPTIONAL_HEADERS = [
  'pilgrim_phone',
  'pilgrim_gender',
  'pilgrim_birthdate',
  'pilgrim_address',
  'pilgrim_postal_code',
  'pilgrim_city',
  'pilgrim_country',
  'extra_codes',
  'total_amount',
];

export interface ParsedCsvRow {
  rowNumber: number;
  values: Record<string, string>;
}

export class CsvParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CsvParseError';
  }
}

const UTF8_BOM_CHAR_CODE = 0xfeff;

function stripBom(text: string): string {
  return text.charCodeAt(0) === UTF8_BOM_CHAR_CODE ? text.slice(1) : text;
}

function decodeBuffer(buffer: Buffer): string {
  return stripBom(buffer.toString('utf-8'));
}

function assertHeadersPresent(headers: string[]): void {
  const missing = CSV_REQUIRED_HEADERS.filter((header) => !headers.includes(header));
  if (missing.length > 0) {
    throw new CsvParseError(`Missing required CSV columns: ${missing.join(', ')}`);
  }
}

function normalizeRow(row: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    result[key.trim()] = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  }
  return result;
}

export function parseBookingCsv(buffer: Buffer): ParsedCsvRow[] {
  const text = decodeBuffer(buffer);
  const result = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t'],
  });
  if (result.errors.length > 0) {
    throw new CsvParseError(`CSV parse error: ${result.errors[0].message}`);
  }
  assertHeadersPresent(result.meta.fields ?? []);
  return result.data.map((row, index) => ({
    rowNumber: index + 2,
    values: normalizeRow(row),
  }));
}
