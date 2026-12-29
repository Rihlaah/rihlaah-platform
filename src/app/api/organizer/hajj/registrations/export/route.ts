import { NextResponse } from 'next/server';

import { hajjCallerOf, hajjErrorResponse } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { readListFilter } from '@/lib/services/hajj-dashboard/list-filters';
import {
  exportHajjRegistrations,
  HajjExportTooLargeError,
} from '@/lib/services/hajj-export/hajj-export-service';

import type { NextRequest } from 'next/server';

// Card #683: the CSV of the registrations of one season (with the active search). The file holds
// personal data, so it is an attachment and is never cached.

const MAX_SEARCH_LENGTH = 100;
const HTTP_UNPROCESSABLE = 422;
const NO_STORE = { 'Cache-Control': 'no-store' };

async function handleGet(request: NextRequest) {
  const translate = await getRequestTranslator('hajj');
  const params = request.nextUrl.searchParams;
  try {
    const { csv, filename } = await exportHajjRegistrations({
      ...hajjCallerOf(request),
      seasonSlug: params.get('season') || null,
      search: (params.get('q') ?? '').slice(0, MAX_SEARCH_LENGTH),
      ...readListFilter(params),
      now: new Date(),
      translate: (key, values) => translate(`csv.${key}`, values),
    });
    return new NextResponse(csv, {
      headers: {
        ...NO_STORE,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    if (error instanceof HajjExportTooLargeError) {
      return NextResponse.json(
        { error: translate('api.exportTooLarge') },
        { status: HTTP_UNPROCESSABLE, headers: NO_STORE },
      );
    }
    return hajjErrorResponse(error, translate);
  }
}

export const GET = withFailedRequestLog('/api/organizer/hajj/registrations/export', handleGet);
