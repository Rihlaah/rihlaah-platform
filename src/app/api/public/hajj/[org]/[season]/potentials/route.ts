import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { answerHajjPotential } from '@/lib/services/hajj-potential-capture/potential-request';
import { hajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { loadPublishedHajjSeason } from '@/lib/services/hajj-registration/public-season-gate';

import type { NextRequest } from 'next/server';

// High on purpose: visitors behind the Celebrity Hajj PHP proxy share one IP, and every pause in
// typing is a save. The number of new entries has its own, lower limit.
const SAVES_PER_WINDOW = 3000;
const NEW_ENTRIES_PER_WINDOW = 100;

interface RouteContext {
  params: Promise<{ org: string; season: string }>;
}

// Card #860: what a visitor typed in the Hajj form before sending it. 204 | 400 | 404 | 422 | 429.
async function handlePost(req: NextRequest, { params }: RouteContext) {
  const { org, season } = await params;
  const language = hajjApiLanguage(req, org);
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, language, {
      bucket: 'hajj-potentials',
      limit: SAVES_PER_WINDOW,
    });
    if (rateLimited) {
      return rateLimited;
    }
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND', language);
    }
    const refuseNewEntry = () =>
      refuseWhenHajjRateLimited(req, language, {
        bucket: 'hajj-potentials-new',
        limit: NEW_ENTRIES_PER_WINDOW,
      });
    const body = await readJsonBody(req);
    return await answerHajjPotential({ gate, body, language, refuseNewEntry });
  } catch (error) {
    return hajjInternalError('save potential', error, language);
  }
}

export const POST = withFailedRequestLog('/api/public/hajj/[org]/[season]/potentials', handlePost);
