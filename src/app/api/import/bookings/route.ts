import { NextResponse } from 'next/server';

import { isAppDisabled } from '@/lib/auth/app-disabled';
import { appDisabledResponse } from '@/lib/auth/app-disabled-response';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { isDevEnv } from '@/lib/helpers/env';
import { readFormData } from '@/lib/helpers/form-body';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { GroupConsistencyError } from '@/lib/services/import/csv-booking-grouper';
import {
  CsvImportDuplicateError,
  CsvImportTooManyRowsError,
  runCsvImport,
} from '@/lib/services/import/csv-booking-import-service';
import { CsvParseError } from '@/lib/services/import/csv-booking-parser';
import { buildCsvTemplate } from '@/lib/services/import/csv-booking-template';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

const MAX_FILE_BYTES = 2 * 1024 * 1024;

// authenticateOrganizer already lets only an active organizer row through (card
// #818); this second look at the role stays because an import writes in bulk.
// An admin acting through an org grant (#281) is an organizer by construction
// and skips this row check — its own users row holds `admin`, not `organizer`.
async function assertOrganizerRole(dbUserId: string): Promise<void> {
  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('role')
    .eq('id', dbUserId)
    .maybeSingle();
  if (!data || !canActAsOrganizer(data.role)) {
    throw new OrganizerForbiddenError('Organizer role required');
  }
}

function disabledInProduction(): NextResponse {
  return new NextResponse(null, { status: 404 });
}

function templateResponse(): NextResponse {
  return new NextResponse(buildCsvTemplate(), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="boekingen-import-template.csv"',
    },
  });
}

async function handleGet(): Promise<NextResponse> {
  if (!isDevEnv()) {
    return disabledInProduction();
  }
  return templateResponse();
}

async function readUploadedFile(formData: FormData): Promise<Buffer> {
  const file = formData.get('file');
  if (!(file instanceof File)) {
    throw new CsvParseError('Geen bestand geüpload');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new CsvParseError('Het bestand is groter dan 2 MB');
  }
  return Buffer.from(await file.arrayBuffer());
}

function isDryRun(formData: FormData): boolean {
  return formData.get('dryRun') === 'true';
}

function mapKnownError(error: unknown): NextResponse | null {
  if (error instanceof OrganizerAuthError) {
    return apiError(API_ERRORS.UNAUTHORIZED, 401);
  }
  if (error instanceof OrganizerForbiddenError) {
    return apiError(API_ERRORS.UNAUTHORIZED, 403);
  }
  if (error instanceof CsvImportDuplicateError) {
    return NextResponse.json(
      { error: 'Dit CSV-bestand is al geïmporteerd', existingImportId: error.existingImportId },
      { status: 409 },
    );
  }
  if (error instanceof CsvImportTooManyRowsError) {
    return apiError('CSV te groot', 413);
  }
  if (error instanceof CsvParseError || error instanceof GroupConsistencyError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return null;
}

async function handlePost(request: NextRequest): Promise<NextResponse> {
  if (!isDevEnv()) {
    return disabledInProduction();
  }
  try {
    const { userId, dbUserId, organizationId, actsViaAdminGrant } = await authenticateOrganizer(
      request.headers.get('authorization'),
      request.headers.get('x-organization-id'),
    );
    if (!actsViaAdminGrant) {
      await assertOrganizerRole(dbUserId);
    }
    const formData = await readFormData(request);
    if (!formData) {
      throw new CsvParseError('Geen bestand geüpload');
    }
    const fileBuffer = await readUploadedFile(formData);
    const outcome = await runCsvImport({
      fileBuffer,
      organizationId,
      userId: dbUserId,
      actorAuthUserId: userId,
      dryRun: isDryRun(formData),
    });
    return NextResponse.json(outcome);
  } catch (error) {
    if (isAppDisabled(error)) {
      return appDisabledResponse();
    }
    const mapped = mapKnownError(error);
    if (mapped) {
      return mapped;
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'import-bookings' });
  }
}

export const GET = withFailedRequestLog('/api/import/bookings', handleGet);
export const POST = withFailedRequestLog('/api/import/bookings', handlePost);
