import { NextResponse } from 'next/server';

import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  hajjSeasonErrorResponse,
  readJsonBody,
  seasonValidationTranslator,
} from '@/lib/services/hajj-seasons/hajj-season-http';
import { createHajjSeason, listHajjSeasons } from '@/lib/services/hajj-seasons/hajj-season-service';

import type { NextRequest } from 'next/server';

// Card #683: the seasons of the organisation of the session. The organisation is never read from
// the body or the URL.

const HTTP_CREATED = 201;

async function handleGet(request: NextRequest) {
  const translate = await getRequestTranslator('hajj');
  try {
    return hajjJson({ seasons: await listHajjSeasons(hajjCallerOf(request)) });
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error, translate);
  }
}

async function handlePost(request: NextRequest) {
  const translate = await getRequestTranslator('hajj');
  try {
    const season = await createHajjSeason({
      ...hajjCallerOf(request),
      input: await readJsonBody(request),
      translate: seasonValidationTranslator(translate),
    });
    return NextResponse.json(
      { season },
      { status: HTTP_CREATED, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error, translate);
  }
}

export const GET = withFailedRequestLog('/api/organizer/hajj/seasons', handleGet);
export const POST = withFailedRequestLog('/api/organizer/hajj/seasons', handlePost);
