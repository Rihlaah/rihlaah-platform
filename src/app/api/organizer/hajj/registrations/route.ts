import { hajjCallerOf, hajjErrorResponse, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { listHajjDashboardRegistrations } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';
import { readListFilter } from '@/lib/services/hajj-dashboard/list-filters';
import { addHajjRegistration } from '@/lib/services/hajj-registration-actions/manual-add-service';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

const MAX_SEARCH_LENGTH = 100;

async function handleGet(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  try {
    const result = await listHajjDashboardRegistrations({
      ...hajjCallerOf(request),
      seasonSlug: params.get('season') || null,
      search: (params.get('q') ?? '').slice(0, MAX_SEARCH_LENGTH),
      page: Number(params.get('page') ?? '1'),
      ...readListFilter(params),
    });
    return hajjJson(result);
  } catch (error: unknown) {
    return hajjErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

/** Card #770: adds a registration by hand. */
async function handlePost(request: NextRequest) {
  try {
    const added = await addHajjRegistration({
      ...hajjCallerOf(request),
      body: await readJsonBody(request),
    });
    return hajjJson(added);
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const GET = withFailedRequestLog('/api/organizer/hajj/registrations', handleGet);
export const POST = withFailedRequestLog('/api/organizer/hajj/registrations', handlePost);
