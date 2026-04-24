import ExcelJS from 'exceljs';

export interface PilgrimRowData {
  voornaam: string;
  achternaam: string;
  geboortedatum: string | number | Date;
  nationaliteit: string | null;
  geslacht: string | null;
  voorkeurstaal: string | null;
  email: string;
  mobiel: string | null;
  adres: string | null;
  postcode: string | null;
  woonplaats: string | null;
  noodcontact_relatie: string | null;
  noodcontact_naam: string | null;
  noodcontact_mobiel: string | null;
  paspoortnummer: string | null;
  paspoort_vervaldatum: string | number | Date;
  visum_status: string | null;
  visum_vervaldatum: string | number | Date;
  medische_aandoeningen: string | null;
  rolstoel: unknown;
  booking_number: string | null;
  co_bookers_together: unknown;
  room_type_booked: string | null;
}

export interface ValidatedRow {
  row: PilgrimRowData;
  rowNumber: number;
}

export class PilgrimImportValidationError extends Error {
  constructor(
    message: string,
    public readonly rowNumber?: number,
  ) {
    super(message);
    this.name = 'PilgrimImportValidationError';
  }
}

function parseStringDate(dateString: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    return dateString;
  }

  const ddmmDashMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(dateString);
  if (ddmmDashMatch) {
    return `${ddmmDashMatch[3]}-${ddmmDashMatch[2]}-${ddmmDashMatch[1]}`;
  }

  const ddmmSlashMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateString);
  if (ddmmSlashMatch) {
    return `${ddmmSlashMatch[3]}-${ddmmSlashMatch[2]}-${ddmmSlashMatch[1]}`;
  }

  const parsed = new Date(dateString);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  return null;
}

export function excelDateToJSDate(
  excelDate: number | string | Date | null | undefined,
): string | null {
  if (!excelDate) {
    return null;
  }

  if (excelDate instanceof Date) {
    return Number.isNaN(excelDate.getTime()) ? null : excelDate.toISOString().split('T')[0];
  }

  if (typeof excelDate === 'string') {
    return parseStringDate(excelDate);
  }

  if (typeof excelDate === 'number' && excelDate > 0) {
    // eslint-disable-next-line no-magic-numbers -- Excel epoch offset and seconds-per-day
    const date = new Date((excelDate - 25569) * 86400 * 1000);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString().split('T')[0];
    }
  }

  return null;
}

export function normalizeBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim();
    return ['ja', 'yes', 'true', '1'].includes(lower);
  }
  return false;
}

function extractRowsFromWorksheet(worksheet: ExcelJS.Worksheet): Record<string, unknown>[] {
  const headers = (worksheet.getRow(1).values as unknown[]).slice(1).map(String);

  const rows: Record<string, unknown>[] = [];

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      return;
    }
    const values = row.values as unknown[];
    const rowData: Record<string, unknown> = {};
    headers.forEach((header, index) => {
      rowData[header] = values[index + 1] ?? null;
    });
    rows.push(rowData);
  });

  return rows;
}

export async function parseExcelFile(fileBuffer: ArrayBuffer): Promise<Record<string, unknown>[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(fileBuffer);
  const worksheet = workbook.worksheets[0];

  return extractRowsFromWorksheet(worksheet);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateSingleRow(row: Record<string, unknown>, rowNumber: number): void {
  if (!row.voornaam || !row.achternaam || !row.email) {
    throw new PilgrimImportValidationError(
      `Rij ${rowNumber}: Voornaam, achternaam en email zijn verplicht`,
      rowNumber,
    );
  }

  if (!EMAIL_REGEX.test(String(row.email))) {
    throw new PilgrimImportValidationError(`Rij ${rowNumber}: Ongeldig e-mailadres`, rowNumber);
  }
}

export function validateAllRows(data: Record<string, unknown>[]): ValidatedRow[] {
  if (data.length === 0) {
    throw new PilgrimImportValidationError('Het bestand bevat geen data');
  }

  const validatedRows: ValidatedRow[] = [];

  for (let i = 0; i < data.length; i++) {
    const rowNumber = i + 2;
    validateSingleRow(data[i], rowNumber);
    validatedRows.push({
      row: data[i] as unknown as PilgrimRowData,
      rowNumber,
    });
  }

  return validatedRows;
}

export function validateFileType(fileName: string): void {
  if (!fileName.endsWith('.xlsx') && !fileName.endsWith('.xls')) {
    throw new PilgrimImportValidationError('Alleen Excel bestanden (.xlsx, .xls) zijn toegestaan');
  }
}
