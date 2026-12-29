import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { mailHajjPricesKnown } from '@/lib/services/hajj-seasons/hajj-price-mail-service';
import { hajjSeasonErrorResponse } from '@/lib/services/hajj-seasons/hajj-season-http';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// One request sends the mails one after the other.
export const maxDuration = 60;

/** Card #764: tells everyone who waits for it that the prices are known. */
async function handlePost(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    return hajjJson(await mailHajjPricesKnown({ ...hajjCallerOf(request), seasonId: id }));
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export const POST = withFailedRequestLog('/api/organizer/hajj/seasons/[id]/price-mail', handlePost);
