import { hajjCallerOf, hajjErrorResponse, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  deleteHajjPotential,
  updateHajjPotential,
} from '@/lib/services/hajj-potentials/potential-action-service';
import { getHajjPotential } from '@/lib/services/hajj-potentials/potential-read-service';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function handleGet(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    return hajjJson(await getHajjPotential({ ...hajjCallerOf(request), potentialId: id }));
  } catch (error: unknown) {
    return hajjErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

async function handlePatch(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    await updateHajjPotential({
      ...hajjCallerOf(request),
      potentialId: id,
      body: await readJsonBody(request),
    });
    return hajjJson({ ok: true });
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

async function handleDelete(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    await deleteHajjPotential({ ...hajjCallerOf(request), potentialId: id });
    return hajjJson({ ok: true });
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const GET = withFailedRequestLog('/api/organizer/hajj/potentials/[id]', handleGet);
export const PATCH = withFailedRequestLog('/api/organizer/hajj/potentials/[id]', handlePatch);
export const DELETE = withFailedRequestLog('/api/organizer/hajj/potentials/[id]', handleDelete);
