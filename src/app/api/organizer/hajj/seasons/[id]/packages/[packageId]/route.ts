import { NextResponse } from 'next/server';

import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  hajjPackageErrorResponse,
  hajjPackageTranslators,
  packageValidationTranslator,
} from '@/lib/services/hajj-packages/hajj-package-http';
import {
  deleteHajjPackage,
  updateHajjPackage,
} from '@/lib/services/hajj-packages/hajj-package-service';
import { readJsonBody } from '@/lib/services/hajj-seasons/hajj-season-http';

import type { NextRequest } from 'next/server';

// Card #765: change, (de)activate or delete one package.

const HTTP_NO_CONTENT = 204;

interface RouteContext {
  params: Promise<{ id: string; packageId: string }>;
}

async function packageRequestOf(request: NextRequest, { params }: RouteContext) {
  const { id, packageId } = await params;
  return { ...hajjCallerOf(request), seasonId: id, packageId };
}

// The whole form is sent, or only `isActive`.
async function handlePatch(request: NextRequest, context: RouteContext) {
  const translators = await hajjPackageTranslators();
  try {
    const updated = await updateHajjPackage({
      ...(await packageRequestOf(request, context)),
      input: await readJsonBody(request),
      translate: packageValidationTranslator(translators),
    });
    return hajjJson({ package: updated });
  } catch (error: unknown) {
    return hajjPackageErrorResponse(error, translators);
  }
}

async function handleDelete(request: NextRequest, context: RouteContext) {
  const translators = await hajjPackageTranslators();
  try {
    await deleteHajjPackage(await packageRequestOf(request, context));
    return new NextResponse(null, {
      status: HTTP_NO_CONTENT,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error: unknown) {
    return hajjPackageErrorResponse(error, translators);
  }
}

export const PATCH = withFailedRequestLog(
  '/api/organizer/hajj/seasons/[id]/packages/[packageId]',
  handlePatch,
);
export const DELETE = withFailedRequestLog(
  '/api/organizer/hajj/seasons/[id]/packages/[packageId]',
  handleDelete,
);
