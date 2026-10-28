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
    throw new CsvParseError(`Ontbrekende verplichte kolommen: ${missing.join(', ')}`);
  }
}

function normalizeRow(row: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    result[key.trim()] = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  }
  return result;
}

// Papa cannot guess a delimiter for a single-column header; the header check
// below reports that case with a clearer message.
const IGNORED_PARSE_ERROR_CODES = new Set(['UndetectableDelimiter']);

function firstBlockingParseError(errors: Papa.ParseError[]): Papa.ParseError | undefined {
  return errors.find((error) => !IGNORED_PARSE_ERROR_CODES.has(error.code));
}

export function parseBookingCsv(buffer: Buffer): ParsedCsvRow[] {
  const text = decodeBuffer(buffer);
  if (text.trim().length === 0) {
    throw new CsvParseError('Het bestand is leeg');
  }
  const result = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t'],
  });
  assertHeadersPresent(result.meta.fields ?? []);
  if (firstBlockingParseError(result.errors)) {
    throw new CsvParseError('Het CSV-bestand kon niet worden gelezen');
  }
  if (result.data.length === 0) {
    throw new CsvParseError('Het bestand bevat alleen een koptekst');
  }
  return result.data.map((row, index) => ({
    rowNumber: index + 2,
    values: normalizeRow(row),
  }));
}
