import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  hajjOverviewErrorResponse,
  overviewValidationTranslator,
} from '@/lib/services/hajj-overview-editor/overview-editor-http';
import {
  getHajjPackageOverview,
  saveHajjPackageOverview,
} from '@/lib/services/hajj-overview-editor/overview-editor-service';
import { hajjPackageTranslators } from '@/lib/services/hajj-packages/hajj-package-http';
import { readJsonBody } from '@/lib/services/hajj-seasons/hajj-season-http';

import type { NextRequest } from 'next/server';

// The hotels, flights and prices of one package: read them, or replace them all in one call.

interface RouteContext {
  params: Promise<{ id: string; packageId: string }>;
}

async function packageRequestOf(request: NextRequest, { params }: RouteContext) {
  const { id, packageId } = await params;
  return { ...hajjCallerOf(request), seasonId: id, packageId };
}

async function handleGet(request: NextRequest, context: RouteContext) {
  const translators = await hajjPackageTranslators();
  try {
    const overview = await getHajjPackageOverview(await packageRequestOf(request, context));
    return hajjJson({ overview });
  } catch (error: unknown) {
    return hajjOverviewErrorResponse(error, translators);
  }
}

async function handlePut(request: NextRequest, context: RouteContext) {
  const translators = await hajjPackageTranslators();
  try {
    const overview = await saveHajjPackageOverview({
      ...(await packageRequestOf(request, context)),
      input: await readJsonBody(request),
      translate: overviewValidationTranslator(translators),
    });
    return hajjJson({ overview });
  } catch (error: unknown) {
    return hajjOverviewErrorResponse(error, translators);
  }
}

export const GET = withFailedRequestLog(
  '/api/organizer/hajj/seasons/[id]/packages/[packageId]/overview',
  handleGet,
);
export const PUT = withFailedRequestLog(
  '/api/organizer/hajj/seasons/[id]/packages/[packageId]/overview',
  handlePut,
);
