import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';
import { changeHajjRegistrationStatus } from '@/lib/services/hajj-registration-actions/status-service';

import type { NextRequest } from 'next/server';

// Card #770: POST { action: 'no_package' | 'cancel' | 'reopen', reason? }.

async function handlePost(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const outcome = await changeHajjRegistrationStatus({
      ...hajjCallerOf(request),
      registrationId: id,
      body: await readJsonBody(request),
    });
    return hajjJson(outcome);
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const POST = withFailedRequestLog(
  '/api/organizer/hajj/registrations/[id]/status',
  handlePost,
);
