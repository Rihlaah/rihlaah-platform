import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  GuideIsLeadGuideError,
  GuideNotFoundError,
} from '@/lib/services/guide/guide-manage-service';
import { assertGuideOrgAccess } from '@/lib/services/guide/guide-org-access';
import {
  convertGuideToCompanion,
  GuideConversionRefusedError,
} from '@/lib/services/guide/guide-to-companion-service';
import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { guideToCompanionSchema } from '@/lib/validations/account.schema';

import type { NextRequest } from 'next/server';

// Card #869: "Omzetten naar Reismedewerker" on the page of a guide.

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const CONTEXT = 'guides-to-companion';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function refusalResponse(
  error: GuideIsLeadGuideError | GuideConversionRefusedError,
): Promise<NextResponse> {
  const translate = await getRequestTranslator('trips.guides.serverMessages');
  const body =
    error instanceof GuideIsLeadGuideError
      ? { code: 'GUIDE_IS_LEAD_GUIDE', error: error.publicMessageIn(translate) }
      : { code: error.code, error: translate(error.messageKey) };
  return NextResponse.json(body, { status: HTTP_CONFLICT });
}

async function errorResponse(error: unknown): Promise<NextResponse> {
  if (error instanceof OrgAccessError) {
    return NextResponse.json({ error: error.publicMessage }, { status: error.status });
  }
  if (error instanceof GuideIsLeadGuideError || error instanceof GuideConversionRefusedError) {
    return refusalResponse(error);
  }
  if (error instanceof GuideNotFoundError) {
    return apiError(await serverMessage('errors.resourceNotFound'), HTTP_NOT_FOUND, {
      error,
      context: CONTEXT,
    });
  }
  const translate = await getRequestTranslator('trips.guides.serverMessages');
  return apiError(translate('convertFailed'), HTTP_INTERNAL_SERVER_ERROR, {
    error,
    context: CONTEXT,
  });
}

async function handlePost(request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  try {
    const { id } = await params;
    await assertGuideOrgAccess(id);
    const input = guideToCompanionSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      const translate = await getRequestTranslator('trips.guides.serverMessages');
      return NextResponse.json(
        { error: translate('roomTypeMissing') },
        { status: HTTP_BAD_REQUEST },
      );
    }
    const pilgrimId = await convertGuideToCompanion(id, input.data.room_type);
    return NextResponse.json({ success: true, pilgrim_id: pilgrimId });
  } catch (error: unknown) {
    return errorResponse(error);
  }
}

export const POST = withFailedRequestLog('/api/guides/[id]/travel-companion', handlePost);
