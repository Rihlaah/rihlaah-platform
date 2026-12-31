import { hajjCallerOf, hajjErrorResponse, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { listHajjPotentials } from '@/lib/services/hajj-potentials/potential-read-service';

import type { NextRequest } from 'next/server';

const MAX_SEARCH_LENGTH = 100;

async function handleGet(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  try {
    return hajjJson(
      await listHajjPotentials({
        ...hajjCallerOf(request),
        seasonSlug: params.get('season') || null,
        search: (params.get('q') ?? '').slice(0, MAX_SEARCH_LENGTH),
        status: params.get('status'),
        page: Number(params.get('page') ?? '1'),
      }),
    );
  } catch (error: unknown) {
    return hajjErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const GET = withFailedRequestLog('/api/organizer/hajj/potentials', handleGet);
