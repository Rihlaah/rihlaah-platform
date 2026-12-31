import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { addHajjPotentialComment } from '@/lib/services/hajj-potentials/potential-action-service';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function handlePost(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    return hajjJson(
      await addHajjPotentialComment({
        ...hajjCallerOf(request),
        potentialId: id,
        body: await readJsonBody(request),
      }),
    );
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const POST = withFailedRequestLog(
  '/api/organizer/hajj/potentials/[id]/comments',
  handlePost,
);
