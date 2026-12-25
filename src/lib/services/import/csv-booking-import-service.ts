import { createHash } from 'crypto';

import { AppDisabledError } from '@/lib/auth/app-disabled';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { type BookingGroup, groupByBookingReference } from './csv-booking-grouper';
import { importBookingGroup, type ImportedBookingResult } from './csv-booking-importer';
import { parseBookingCsv, type ParsedCsvRow } from './csv-booking-parser';
import { csvBookingRowSchema, type ValidatedCsvBookingRow } from './csv-booking-row-schema';
import { type GroupValidationIssue, validateGroups } from './csv-booking-validator';

import type { ImportScope } from './csv-booking-pilgrim-attacher';

const MAX_ROWS = 1000;

export interface RowError {
  rowNumber: number;
  message: string;
}

export interface ImportReport {
  totalRows: number;
  totalGroups: number;
  rowErrors: RowError[];
  groupIssues: GroupValidationIssue[];
  results: ImportedBookingResult[];
  status: 'dry_run' | 'succeeded' | 'partial' | 'failed';
}

export interface CsvImportInput {
  fileBuffer: Buffer;
  organizationId: string;
  userId: string;
  /** Auth user id of the organizer running the import (card #587). */
  actorAuthUserId: string;
  dryRun: boolean;
}

export interface CsvImportOutcome {
  report: ImportReport;
  importId: string;
}

export class CsvImportDuplicateError extends Error {
  constructor(public readonly existingImportId: string) {
    super('CSV file has already been imported successfully for this organization');
    this.name = 'CsvImportDuplicateError';
  }
}

export class CsvImportTooManyRowsError extends Error {
  constructor(public readonly count: number) {
    super(`Too many rows in CSV (${count} > ${MAX_ROWS})`);
    this.name = 'CsvImportTooManyRowsError';
  }
}

function hashBuffer(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

async function findExistingSuccessfulImport(
  organizationId: string,
  fileHash: string,
): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('booking_imports')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('file_hash', fileHash)
    .eq('status', 'succeeded')
    .maybeSingle();
  return data?.id ?? null;
}

function validateParsedRows(rows: ParsedCsvRow[]): {
  validRows: Array<{ rowNumber: number; row: ValidatedCsvBookingRow }>;
  rowErrors: RowError[];
} {
  const validRows: Array<{ rowNumber: number; row: ValidatedCsvBookingRow }> = [];
  const rowErrors: RowError[] = [];
  for (const parsed of rows) {
    const result = csvBookingRowSchema.safeParse(parsed.values);
    if (result.success) {
      validRows.push({ rowNumber: parsed.rowNumber, row: result.data });
    } else {
      rowErrors.push({
        rowNumber: parsed.rowNumber,
        message: result.error.issues.map((issue) => issue.message).join('; '),
      });
    }
  }
  return { validRows, rowErrors };
}

function deriveReportStatus(
  report: Omit<ImportReport, 'status'>,
  dryRun: boolean,
): ImportReport['status'] {
  if (dryRun) {
    return 'dry_run';
  }
  const hasResults = report.results.length > 0;
  const allSucceeded = hasResults && report.results.every((result) => result.status === 'success');
  if (allSucceeded && report.rowErrors.length === 0 && report.groupIssues.length === 0) {
    return 'succeeded';
  }
  const anySucceeded = report.results.some((result) => result.status === 'success');
  return anySucceeded ? 'partial' : 'failed';
}

// Card #819: a disabled app takes nobody new. Asked before the first booking is created, so the
// import leaves nothing behind. An unreadable state imports nothing either.
async function ensureAppAcceptsPeople(organizationId: string): Promise<void> {
  const { data, error } = await getSupabaseAdmin().rpc('organization_app_disabled', {
    p_organization_id: organizationId,
  });
  if (error) {
    throw new Error(`Failed to read the app state: ${error.message}`);
  }
  if (data) {
    throw new AppDisabledError();
  }
}

async function runGroupImports(
  groups: BookingGroup[],
  scope: ImportScope,
): Promise<ImportedBookingResult[]> {
  await ensureAppAcceptsPeople(scope.organizationId);
  const results: ImportedBookingResult[] = [];
  for (const group of groups) {
    results.push(await importBookingGroup(group, scope));
  }
  return results;
}

async function persistImportRecord(input: {
  organizationId: string;
  userId: string;
  fileHash: string;
  report: ImportReport;
}): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_imports')
    .insert({
      organization_id: input.organizationId,
      user_id: input.userId,
      file_hash: input.fileHash,
      status: input.report.status,
      summary: input.report as unknown as Record<string, unknown>,
    })
    .select('id')
    .single();
  if (error || !data) {
    throw new Error(`Failed to persist booking_imports record: ${error?.message ?? 'no data'}`);
  }
  return data.id;
}

async function ensureNotAlreadyImported(
  organizationId: string,
  fileHash: string,
  dryRun: boolean,
): Promise<void> {
  if (dryRun) {
    return;
  }
  const existing = await findExistingSuccessfulImport(organizationId, fileHash);
  if (existing) {
    throw new CsvImportDuplicateError(existing);
  }
}

function buildReport(args: {
  totalRows: number;
  groups: BookingGroup[];
  rowErrors: RowError[];
  groupIssues: GroupValidationIssue[];
  results: ImportedBookingResult[];
  dryRun: boolean;
}): ImportReport {
  const base = {
    totalRows: args.totalRows,
    totalGroups: args.groups.length,
    rowErrors: args.rowErrors,
    groupIssues: args.groupIssues,
    results: args.results,
  };
  return { ...base, status: deriveReportStatus(base, args.dryRun) };
}

export async function runCsvImport(input: CsvImportInput): Promise<CsvImportOutcome> {
  const fileHash = hashBuffer(input.fileBuffer);
  await ensureNotAlreadyImported(input.organizationId, fileHash, input.dryRun);

  const parsed = parseBookingCsv(input.fileBuffer);
  if (parsed.length > MAX_ROWS) {
    throw new CsvImportTooManyRowsError(parsed.length);
  }

  const { validRows, rowErrors } = validateParsedRows(parsed);
  const groups = groupByBookingReference(validRows);
  const groupIssues = validateGroups(groups);

  const canImport = !input.dryRun && rowErrors.length === 0 && groupIssues.length === 0;
  const scope = { organizationId: input.organizationId, actorAuthUserId: input.actorAuthUserId };
  const results = canImport ? await runGroupImports(groups, scope) : [];

  const report = buildReport({
    totalRows: parsed.length,
    groups,
    rowErrors,
    groupIssues,
    results,
    dryRun: input.dryRun,
  });

  const importId = await persistImportRecord({
    organizationId: input.organizationId,
    userId: input.userId,
    fileHash,
    report,
  });

  return { report, importId };
}
