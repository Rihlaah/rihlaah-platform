import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { hajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { answerPriceUpdates } from '@/lib/services/hajj-registration/mail-requests';
import { loadPublishedHajjSeason } from '@/lib/services/hajj-registration/public-season-gate';

import type { NextRequest } from 'next/server';

const REQUESTS_PER_WINDOW = 5;

interface RouteContext {
  params: Promise<{ org: string; season: string }>;
}

// Card #763: keeps an address that wants to hear when the prices are known. 200 {ok} | 422 INVALID.
async function handlePost(req: NextRequest, { params }: RouteContext) {
  const { org, season } = await params;
  const language = hajjApiLanguage(req, org);
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, language, {
      bucket: 'hajj-price-updates',
      limit: REQUESTS_PER_WINDOW,
    });
    if (rateLimited) {
      return rateLimited;
    }
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND', language);
    }
    return await answerPriceUpdates({ gate, body: await readJsonBody(req), language });
  } catch (error) {
    return hajjInternalError('price updates', error, language);
  }
}

export const POST = withFailedRequestLog('/api/public/hajj/[org]/[season]/price-updates', handlePost);
