import { NextResponse } from 'next/server';

import { recordHajjAnalyticsBatch } from '@/lib/services/hajj-analytics/hajj-event-ingest';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { loadPublishedHajjSeason } from '@/lib/services/hajj-registration/public-season-gate';
import { hajjAnalyticsBatchSchema } from '@/lib/validations/hajj-analytics-event.schema';

import type { NextRequest } from 'next/server';

// High on purpose: visitors behind the Celebrity Hajj PHP proxy share one IP.
const EVENT_BATCHES_PER_WINDOW = 3000;
const HTTP_BAD_REQUEST = 400;
const HTTP_NO_CONTENT = 204;

interface RouteContext {
  params: Promise<{ org: string; season: string }>;
}

function invalidBatchResponse(): NextResponse {
  return NextResponse.json(
    { code: 'INVALID', error: 'Deze gegevens zijn niet goed doorgekomen.' },
    { status: HTTP_BAD_REQUEST },
  );
}

// Card #687: the anonymous events of the public Hajj page. 204 | 400 {code:'INVALID'} |
// 404 {code:'NOT_FOUND'} | 429. No personal data: ids, event keys and enums only.
export async function POST(req: NextRequest, { params }: RouteContext) {
  try {
    const rateLimited = await refuseWhenHajjRateLimited(
      req,
      'hajj-events',
      EVENT_BATCHES_PER_WINDOW,
    );
    if (rateLimited) {
      return rateLimited;
    }
    const { org, season } = await params;
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND');
    }
    const parsed = hajjAnalyticsBatchSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      return invalidBatchResponse();
    }
    const scope = { organizationId: gate.organization.id, seasonId: gate.season.id };
    const isRecorded = await recordHajjAnalyticsBatch(scope, parsed.data);
    return isRecorded ? new NextResponse(null, { status: HTTP_NO_CONTENT }) : hajjApiError('INTERNAL');
  } catch (error) {
    return hajjInternalError('record analytics events', error);
  }
}
