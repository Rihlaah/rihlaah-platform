import { NextResponse } from 'next/server';

import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  hajjPackageErrorResponse,
  hajjPackageTranslators,
  packageValidationTranslator,
} from '@/lib/services/hajj-packages/hajj-package-http';
import {
  createHajjPackage,
  listHajjPackages,
} from '@/lib/services/hajj-packages/hajj-package-service';
import { readJsonBody } from '@/lib/services/hajj-seasons/hajj-season-http';

import type { NextRequest } from 'next/server';

// Card #765: the packages of one season of the organisation of the session.

const HTTP_CREATED = 201;

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function handleGet(request: NextRequest, { params }: RouteContext) {
  const translators = await hajjPackageTranslators();
  try {
    const { id } = await params;
    return hajjJson(await listHajjPackages({ ...hajjCallerOf(request), seasonId: id }));
  } catch (error: unknown) {
    return hajjPackageErrorResponse(error, translators);
  }
}

async function handlePost(request: NextRequest, { params }: RouteContext) {
  const translators = await hajjPackageTranslators();
  try {
    const { id } = await params;
    const created = await createHajjPackage({
      ...hajjCallerOf(request),
      seasonId: id,
      input: await readJsonBody(request),
      translate: packageValidationTranslator(translators),
    });
    return NextResponse.json(
      { package: created },
      { status: HTTP_CREATED, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: unknown) {
    return hajjPackageErrorResponse(error, translators);
  }
}

export const GET = withFailedRequestLog('/api/organizer/hajj/seasons/[id]/packages', handleGet);
export const POST = withFailedRequestLog('/api/organizer/hajj/seasons/[id]/packages', handlePost);
