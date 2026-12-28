import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { sendHajjPackageLink } from '@/lib/services/hajj-package-request/send-one';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Cards #769 and #830: `{step}`, asks this customer for the package or the details (again). */
async function handlePost(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    const body = await readJsonBody(request);
    await sendHajjPackageLink({ ...hajjCallerOf(request), registrationId: id, body });
    return hajjJson({ ok: true });
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const POST = withFailedRequestLog(
  '/api/organizer/hajj/registrations/[id]/package-link',
  handlePost,
);
