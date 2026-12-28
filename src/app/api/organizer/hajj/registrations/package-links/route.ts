import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { requestHajjRegistrations } from '@/lib/services/hajj-package-request/send-bulk';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

// One request sends the mails one after the other.
export const maxDuration = 60;

/** Card #764: asks the picked registrations for the package or the details. */
async function handlePost(request: NextRequest) {
  try {
    const body = await readJsonBody(request);
    return hajjJson(await requestHajjRegistrations({ ...hajjCallerOf(request), body }));
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const POST = withFailedRequestLog(
  '/api/organizer/hajj/registrations/package-links',
  handlePost,
);
