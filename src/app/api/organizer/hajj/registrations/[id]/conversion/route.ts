import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { hajjConversionErrorResponse } from '@/lib/services/hajj-conversion/conversion-responses';
import { convertHajjRegistration } from '@/lib/services/hajj-conversion/convert-service';
import { previewHajjConversion } from '@/lib/services/hajj-conversion/preview-service';
import { hajjActionErrorResponse } from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

// The files, accounts and mail of a whole group follow the conversion.
export const maxDuration = 60;

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Card #772: what converting this registration would do. */
async function handleGet(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    return hajjJson(await previewHajjConversion({ ...hajjCallerOf(request), registrationId: id }));
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

/** Card #772: "Omzetten naar reis". */
async function handlePost(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    return hajjJson(
      await convertHajjRegistration({ ...hajjCallerOf(request), registrationId: id }),
    );
  } catch (error: unknown) {
    return hajjConversionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const GET = withFailedRequestLog(
  '/api/organizer/hajj/registrations/[id]/conversion',
  handleGet,
);
export const POST = withFailedRequestLog(
  '/api/organizer/hajj/registrations/[id]/conversion',
  handlePost,
);
