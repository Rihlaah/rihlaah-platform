import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { BookingGroup } from '@/lib/services/import/csv-booking-grouper';
import type { ImportedBookingResult } from '@/lib/services/import/csv-booking-importer';
import type { ImportScope } from '@/lib/services/import/csv-booking-pilgrim-attacher';

const importBookingGroupMock =
  vi.fn<(group: BookingGroup, scope: ImportScope) => Promise<ImportedBookingResult>>();
vi.mock('@/lib/services/import/csv-booking-importer', () => ({
  importBookingGroup: importBookingGroupMock,
}));

let existingImport: { id: string } | null = null;
const insertedRecords: Array<Record<string, unknown>> = [];

function makeBookingImportsBuilder() {
  const builder = {
    select: () => builder,
    eq: () => builder,
    maybeSingle: () => Promise.resolve({ data: existingImport, error: null }),
    insert: (row: Record<string, unknown>) => {
      insertedRecords.push(row);
      return {
        select: () => ({
          single: () => Promise.resolve({ data: { id: 'import-1' }, error: null }),
        }),
      };
    },
  };
  return builder;
}

const rpcMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: () => makeBookingImportsBuilder(), rpc: rpcMock }),
}));

const { runCsvImport, CsvImportDuplicateError, CsvImportTooManyRowsError } =
  await import('@/lib/services/import/csv-booking-import-service');

const TRIP_ID = '123e4567-e89b-42d3-a456-426614174000';
const ROOM_ID = '123e4567-e89b-42d3-a456-426614174001';

const CSV_HEADER = [
  'booking_reference',
  'trip_id',
  'pilgrim_first_name',
  'pilgrim_last_name',
  'pilgrim_email',
  'pilgrim_birthdate',
  'pilgrim_address',
  'pilgrim_postal_code',
  'pilgrim_city',
  'room_type_count_id',
  'room_type_label',
  'payment_method',
].join(',');

function csvRow(overrides: Partial<Record<string, string>> = {}): string {
  const fields = {
    booking_reference: 'BK001',
    trip_id: TRIP_ID,
    pilgrim_first_name: 'Ahmed',
    pilgrim_last_name: 'Ali',
    pilgrim_email: 'ahmed@example.com',
    pilgrim_birthdate: '1990-05-15',
    pilgrim_address: 'Teststraat 1',
    pilgrim_postal_code: '1234AB',
    pilgrim_city: 'Amsterdam',
    room_type_count_id: ROOM_ID,
    room_type_label: '2-persoons',
    payment_method: 'full',
    ...overrides,
  };
  return [
    fields.booking_reference,
    fields.trip_id,
    fields.pilgrim_first_name,
    fields.pilgrim_last_name,
    fields.pilgrim_email,
    fields.pilgrim_birthdate,
    fields.pilgrim_address,
    fields.pilgrim_postal_code,
    fields.pilgrim_city,
    fields.room_type_count_id,
    fields.room_type_label,
    fields.payment_method,
  ].join(',');
}

function buildCsv(rows: string[]): Buffer {
  return Buffer.from([CSV_HEADER, ...rows].join('\n'));
}

function successResult(reference: string): ImportedBookingResult {
  return { reference, status: 'success', bookingId: `b-${reference}`, bookingNumber: reference };
}

function errorResult(reference: string): ImportedBookingResult {
  return { reference, status: 'error', error: 'boom' };
}

function importInput(overrides: { fileBuffer: Buffer; dryRun: boolean }) {
  return {
    organizationId: 'org-1',
    userId: 'user-1',
    actorAuthUserId: 'auth-actor-1',
    fileBuffer: overrides.fileBuffer,
    dryRun: overrides.dryRun,
  };
}

beforeEach(() => {
  existingImport = null;
  insertedRecords.length = 0;
  importBookingGroupMock.mockReset();
  rpcMock.mockReset();
  rpcMock.mockResolvedValue({ data: false, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('runCsvImport', () => {
  it('TC-IMPORT-001: dry run returns a dry_run report without importing anything', async () => {
    const csv = buildCsv([csvRow()]);

    const outcome = await runCsvImport(importInput({ fileBuffer: csv, dryRun: true }));

    expect(outcome.report.status).toBe('dry_run');
    expect(outcome.report.totalRows).toBe(1);
    expect(outcome.report.results).toEqual([]);
    expect(importBookingGroupMock).not.toHaveBeenCalled();
  });

  it('TC-IMPORT-004: throws CsvImportDuplicateError when the file was already imported', async () => {
    existingImport = { id: 'existing-import-1' };
    const csv = buildCsv([csvRow()]);

    let caught: unknown;
    try {
      await runCsvImport(importInput({ fileBuffer: csv, dryRun: false }));
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(CsvImportDuplicateError);
    expect((caught as InstanceType<typeof CsvImportDuplicateError>).existingImportId).toBe(
      'existing-import-1',
    );
  });

  it('TC-IMPORT-004: dry run bypasses the duplicate-import check', async () => {
    existingImport = { id: 'existing-import-1' };
    const csv = buildCsv([csvRow()]);

    const outcome = await runCsvImport(importInput({ fileBuffer: csv, dryRun: true }));

    expect(outcome.report.status).toBe('dry_run');
  });

  it('TC-IMPORT-006: throws CsvImportTooManyRowsError for more than 1000 rows', async () => {
    const rows = Array.from({ length: 1001 }, (_, index) =>
      csvRow({ booking_reference: `BK${index}`, pilgrim_email: `p${index}@example.com` }),
    );
    const csv = buildCsv(rows);

    await expect(
      runCsvImport(importInput({ fileBuffer: csv, dryRun: false })),
    ).rejects.toBeInstanceOf(CsvImportTooManyRowsError);
  });

  it('TC-IMPORT-008: derives succeeded status when every group imports successfully', async () => {
    importBookingGroupMock.mockResolvedValue(successResult('BK001'));
    const csv = buildCsv([csvRow({ booking_reference: 'BK001' })]);

    const outcome = await runCsvImport(importInput({ fileBuffer: csv, dryRun: false }));

    expect(outcome.report.status).toBe('succeeded');
    expect(importBookingGroupMock).toHaveBeenCalledWith(expect.anything(), {
      organizationId: 'org-1',
      actorAuthUserId: 'auth-actor-1',
    });
  });

  it('TC-IMPORT-008: derives partial status when some groups fail and others succeed', async () => {
    importBookingGroupMock
      .mockResolvedValueOnce(successResult('BK001'))
      .mockResolvedValueOnce(errorResult('BK002'));
    const csv = buildCsv([
      csvRow({ booking_reference: 'BK001' }),
      csvRow({ booking_reference: 'BK002', pilgrim_email: 'other@example.com' }),
    ]);

    const outcome = await runCsvImport(importInput({ fileBuffer: csv, dryRun: false }));

    expect(outcome.report.status).toBe('partial');
  });

  it('TC-IMPORT-008: derives failed status when every group errors', async () => {
    importBookingGroupMock.mockResolvedValue(errorResult('BK001'));
    const csv = buildCsv([csvRow({ booking_reference: 'BK001' })]);

    const outcome = await runCsvImport(importInput({ fileBuffer: csv, dryRun: false }));

    expect(outcome.report.status).toBe('failed');
  });
});

// Card #819: a disabled app takes nobody new, so the import must not create a booking for it.
describe('runCsvImport for a company whose app is disabled', () => {
  const csv = () => buildCsv([csvRow()]);

  it('refuses the whole import before anything is created', async () => {
    rpcMock.mockResolvedValue({ data: true, error: null });

    await expect(
      runCsvImport(importInput({ fileBuffer: csv(), dryRun: false })),
    ).rejects.toMatchObject({ errorCode: 'app_disabled' });
    expect(rpcMock).toHaveBeenCalledWith('organization_app_disabled', {
      p_organization_id: 'org-1',
    });
    expect(importBookingGroupMock).not.toHaveBeenCalled();
    expect(insertedRecords).toEqual([]);
  });

  it('refuses the preview too', async () => {
    rpcMock.mockResolvedValue({ data: true, error: null });

    await expect(
      runCsvImport(importInput({ fileBuffer: csv(), dryRun: true })),
    ).rejects.toMatchObject({ errorCode: 'app_disabled' });
    expect(insertedRecords).toEqual([]);
  });

  it('imports nothing when the app state cannot be read', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: 'timeout' } });

    await expect(runCsvImport(importInput({ fileBuffer: csv(), dryRun: false }))).rejects.toThrow(
      'timeout',
    );
    expect(importBookingGroupMock).not.toHaveBeenCalled();
  });
});

describe('runCsvImport before the backend can disable an app', () => {
  it.each([
    { code: 'PGRST202', message: 'Could not find the function' },
    { code: '42883', message: 'function organization_app_disabled(uuid) does not exist' },
  ])('imports as before ($code)', async (error) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    rpcMock.mockResolvedValue({ data: null, error });
    importBookingGroupMock.mockResolvedValue(successResult('BK001'));

    const outcome = await runCsvImport(
      importInput({ fileBuffer: buildCsv([csvRow()]), dryRun: false }),
    );

    expect(outcome.report.status).toBe('succeeded');
  });
});
