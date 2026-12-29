import { hajjCallerOf, hajjErrorResponse, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { getHajjModuleStatus } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';

import type { NextRequest } from 'next/server';

async function handleGet(request: NextRequest) {
  try {
    return hajjJson(await getHajjModuleStatus(hajjCallerOf(request)));
  } catch (error: unknown) {
    return hajjErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const GET = withFailedRequestLog('/api/organizer/hajj/module', handleGet);
