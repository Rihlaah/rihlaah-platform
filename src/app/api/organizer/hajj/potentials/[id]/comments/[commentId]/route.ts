import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { removeHajjPotentialComment } from '@/lib/services/hajj-potentials/potential-action-service';
import { hajjActionErrorResponse } from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string; commentId: string }>;
}

async function handleDelete(request: NextRequest, context: RouteContext) {
  const { id, commentId } = await context.params;
  try {
    await removeHajjPotentialComment({ ...hajjCallerOf(request), potentialId: id, commentId });
    return hajjJson({ ok: true });
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const DELETE = withFailedRequestLog(
  '/api/organizer/hajj/potentials/[id]/comments/[commentId]',
  handleDelete,
);
