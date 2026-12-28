import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  describeHajjTraveller,
  removeHajjTraveller,
} from '@/lib/services/hajj-conversion/traveller-removal';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ tripId: string; pilgrimId: string }>;
}

async function travellerRequest(request: NextRequest, context: RouteContext) {
  return { ...hajjCallerOf(request), ...(await context.params) };
}

/** Card #773: whether this pilgrim came through a hajj registration, and is its last traveller. */
async function handleGet(request: NextRequest, context: RouteContext) {
  const traveller = await travellerRequest(request, context);
  try {
    return hajjJson(await describeHajjTraveller(traveller));
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

/** Card #773: removes a traveller of a converted registration from the hajj trip. */
async function handlePost(request: NextRequest, context: RouteContext) {
  const traveller = await travellerRequest(request, context);
  try {
    const body = await readJsonBody(request);
    return hajjJson(await removeHajjTraveller({ ...traveller, body }));
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const GET = withFailedRequestLog(
  '/api/organizer/hajj/trips/[tripId]/travellers/[pilgrimId]',
  handleGet,
);
export const POST = withFailedRequestLog(
  '/api/organizer/hajj/trips/[tripId]/travellers/[pilgrimId]',
  handlePost,
);
