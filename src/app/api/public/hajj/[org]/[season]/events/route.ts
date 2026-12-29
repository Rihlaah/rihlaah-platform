import { NextResponse } from 'next/server';

import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { recordHajjAnalyticsBatch } from '@/lib/services/hajj-analytics/hajj-event-ingest';
import { hajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  hajjInvalidBatchError,
  readJsonBody,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { loadPublishedHajjSeason } from '@/lib/services/hajj-registration/public-season-gate';
import { hajjAnalyticsBatchSchema } from '@/lib/validations/hajj-analytics-event.schema';

import type { NextRequest } from 'next/server';

// High on purpose: visitors behind the Celebrity Hajj PHP proxy share one IP.
const EVENT_BATCHES_PER_WINDOW = 3000;
const HTTP_NO_CONTENT = 204;

interface RouteContext {
  params: Promise<{ org: string; season: string }>;
}

// Card #687: the anonymous events of the public Hajj page. 204 | 400 {code:'INVALID'} |
// 404 {code:'NOT_FOUND'} | 429. No personal data: ids, event keys and enums only.
async function handlePost(req: NextRequest, { params }: RouteContext) {
  const { org, season } = await params;
  const language = hajjApiLanguage(req, org);
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, language, {
      bucket: 'hajj-events',
      limit: EVENT_BATCHES_PER_WINDOW,
    });
    if (rateLimited) {
      return rateLimited;
    }
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND', language);
    }
    const parsed = hajjAnalyticsBatchSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      return hajjInvalidBatchError(language);
    }
    const scope = { organizationId: gate.organization.id, seasonId: gate.season.id };
    const isRecorded = await recordHajjAnalyticsBatch(scope, parsed.data);
    return isRecorded ? new NextResponse(null, { status: HTTP_NO_CONTENT }) : hajjApiError('INTERNAL', language);
  } catch (error) {
    return hajjInternalError('record analytics events', error, language);
  }
}

export const POST = withFailedRequestLog('/api/public/hajj/[org]/[season]/events', handlePost);
