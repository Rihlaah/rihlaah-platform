// @vitest-environment node
import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as CsvImportService from '@/lib/services/import/csv-booking-import-service';

const isDevEnvMock = vi.fn();
vi.mock('@/lib/helpers/env', () => ({ isDevEnv: isDevEnvMock }));

const authenticateOrganizerMock = vi.fn();
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: authenticateOrganizerMock,
}));

// The route's organizer-role guard (added by the API auth audit, #468) reads
// the caller's role through getSupabaseAdmin(); without this mock the guard
// throws and every request maps to a 500.
const callerUserRole = { value: ['organizer'] as string[] };
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { role: callerUserRole.value }, error: null }),
        }),
      }),
    }),
  }),
}));

const runCsvImportMock = vi.fn();
vi.mock('@/lib/services/import/csv-booking-import-service', async () => {
  const actual = await vi.importActual<typeof CsvImportService>(
    '@/lib/services/import/csv-booking-import-service',
  );
  return { ...actual, runCsvImport: runCsvImportMock };
});

const { CsvImportDuplicateError, CsvImportTooManyRowsError } =
  await import('@/lib/services/import/csv-booking-import-service');
const { GET, POST } = await import('@/app/api/import/bookings/route');
const { AppDisabledError } = await import('@/lib/auth/app-disabled');

function buildPostRequest(formData: FormData): NextRequest {
  return new NextRequest('https://preview.test/api/import/bookings', {
    method: 'POST',
    headers: { authorization: 'Bearer test-token', 'x-organization-id': 'org-1' },
    body: formData,
  });
}

function buildUploadForm(dryRun = false): FormData {
  const formData = new FormData();
  const file = new File(['booking_reference\nBK001'], 'bookings.csv', { type: 'text/csv' });
  formData.append('file', file);
  if (dryRun) {
    formData.append('dryRun', 'true');
  }
  return formData;
}

function mockAuthenticatedOrganizer(): void {
  authenticateOrganizerMock.mockResolvedValue({
    userId: 'auth-user-1',
    dbUserId: 'user-1',
    organizationId: 'org-1',
  });
}

beforeEach(() => {
  isDevEnvMock.mockReset();
  authenticateOrganizerMock.mockReset();
  runCsvImportMock.mockReset();
  callerUserRole.value = ['organizer'];
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/import/bookings', () => {
  it('TC-IMPORT-002: returns 404 outside dev environments', async () => {
    isDevEnvMock.mockReturnValue(false);

    const response = await GET();

    expect(response.status).toBe(404);
  });

  it('returns the CSV template with a 200 in a dev environment', async () => {
    isDevEnvMock.mockReturnValue(true);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/csv');
  });
});

describe('POST /api/import/bookings', () => {
  it('TC-IMPORT-002: returns 404 outside dev environments', async () => {
    isDevEnvMock.mockReturnValue(false);

    const response = await POST(buildPostRequest(buildUploadForm()));

    expect(response.status).toBe(404);
    expect(authenticateOrganizerMock).not.toHaveBeenCalled();
  });

  // Card #279: admin grants nothing on the platform.
  it.each([[['pilgrim']], [['admin']], [['admin', 'organizer']]])(
    'rejects a %j caller with a 403',
    async (role) => {
      isDevEnvMock.mockReturnValue(true);
      authenticateOrganizerMock.mockResolvedValue({ dbUserId: 'user-1', organizationId: 'org-1' });
      callerUserRole.value = role;

      const response = await POST(buildPostRequest(buildUploadForm()));

      expect(response.status).toBe(403);
      expect(runCsvImportMock).not.toHaveBeenCalled();
    },
  );

  it('TC-IMPORT-004: maps CsvImportDuplicateError to a 409 with the existing import id', async () => {
    isDevEnvMock.mockReturnValue(true);
    mockAuthenticatedOrganizer();
    runCsvImportMock.mockRejectedValue(new CsvImportDuplicateError('existing-import-1'));

    const response = await POST(buildPostRequest(buildUploadForm()));
    const body = (await response.json()) as { error?: string; existingImportId?: string };

    expect(response.status).toBe(409);
    expect(body).toEqual({
      error: 'Dit CSV-bestand is al geïmporteerd',
      existingImportId: 'existing-import-1',
    });
  });

  it('TC-IMPORT-006: maps CsvImportTooManyRowsError to a 413', async () => {
    isDevEnvMock.mockReturnValue(true);
    mockAuthenticatedOrganizer();
    runCsvImportMock.mockRejectedValue(new CsvImportTooManyRowsError(1001));

    const response = await POST(buildPostRequest(buildUploadForm()));

    expect(response.status).toBe(413);
  });

  it('answers a disabled app with a 409 and the Dutch refusal', async () => {
    isDevEnvMock.mockReturnValue(true);
    mockAuthenticatedOrganizer();
    runCsvImportMock.mockRejectedValue(new AppDisabledError());

    const response = await POST(buildPostRequest(buildUploadForm()));
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(409);
    expect(body.error).toBe(
      'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.',
    );
  });

  it('returns the import outcome with a 200 on success', async () => {
    isDevEnvMock.mockReturnValue(true);
    mockAuthenticatedOrganizer();
    const outcome = {
      report: {
        status: 'succeeded',
        totalRows: 1,
        totalGroups: 1,
        rowErrors: [],
        groupIssues: [],
        results: [],
      },
      importId: 'import-1',
    };
    runCsvImportMock.mockResolvedValue(outcome);

    const response = await POST(buildPostRequest(buildUploadForm(true)));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual(outcome);
    expect(runCsvImportMock).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        userId: 'user-1',
        actorAuthUserId: 'auth-user-1',
        dryRun: true,
      }),
    );
  });

  // Card #281: an admin acting through an org grant is an organizer by
  // construction; its own users row holds `admin`, so the row check is skipped.
  it('lets an admin acting through an org grant import without the users-role check', async () => {
    isDevEnvMock.mockReturnValue(true);
    callerUserRole.value = ['admin'];
    authenticateOrganizerMock.mockResolvedValue({
      dbUserId: 'admin-1',
      organizationId: 'org-1',
      actsViaAdminGrant: true,
    });
    runCsvImportMock.mockResolvedValue({ report: { status: 'succeeded' }, importId: 'import-2' });

    const response = await POST(buildPostRequest(buildUploadForm(true)));

    expect(response.status).toBe(200);
    expect(runCsvImportMock).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-1', userId: 'admin-1' }),
    );
  });

  it('still rejects an admin row without an org grant', async () => {
    isDevEnvMock.mockReturnValue(true);
    callerUserRole.value = ['admin'];
    authenticateOrganizerMock.mockResolvedValue({ dbUserId: 'admin-1', organizationId: 'org-1' });

    const response = await POST(buildPostRequest(buildUploadForm(true)));

    expect(response.status).toBe(403);
    expect(runCsvImportMock).not.toHaveBeenCalled();
  });
});
