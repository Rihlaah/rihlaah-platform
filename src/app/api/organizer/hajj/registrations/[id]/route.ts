import { hajjCallerOf, hajjErrorResponse, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { getHajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';
import { saveHajjRegistration } from '@/lib/services/hajj-registration-actions/update-service';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function handleGet(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    return hajjJson(
      await getHajjRegistrationDetail({ ...hajjCallerOf(request), registrationId: id }),
    );
  } catch (error: unknown) {
    return hajjErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

/** Card #770: saves the whole registration, until the conversion. */
async function handlePatch(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    await saveHajjRegistration({
      ...hajjCallerOf(request),
      registrationId: id,
      body: await readJsonBody(request),
    });
    return hajjJson({ ok: true });
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const GET = withFailedRequestLog('/api/organizer/hajj/registrations/[id]', handleGet);
export const PATCH = withFailedRequestLog('/api/organizer/hajj/registrations/[id]', handlePatch);
