import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { ensureBookingDomainsLoaded } from '@/lib/services/booking/booking-domain-loader';
import { hajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { answerProgressLink } from '@/lib/services/hajj-registration/mail-requests';
import { hajjSeasonPageUrl } from '@/lib/services/hajj-registration/public-links';
import { loadPublishedHajjSeason } from '@/lib/services/hajj-registration/public-season-gate';

import type { NextRequest } from 'next/server';

const REQUESTS_PER_WINDOW = 5;

interface RouteContext {
  params: Promise<{ org: string; season: string }>;
}

// Card #763: mails the visitor a link to go on with the guide on another device. 200 {ok} | 422 INVALID.
async function handlePost(req: NextRequest, { params }: RouteContext) {
  const { org, season } = await params;
  const language = hajjApiLanguage(req, org);
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, language, {
      bucket: 'hajj-progress-link',
      limit: REQUESTS_PER_WINDOW,
    });
    if (rateLimited) {
      return rateLimited;
    }
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND', language);
    }
    await ensureBookingDomainsLoaded();
    const seasonUrl = hajjSeasonPageUrl({
      headers: req.headers,
      orgSlug: gate.organization.slug,
      seasonSlug: gate.season.slug,
    });
    return await answerProgressLink({ gate, body: await readJsonBody(req), language, seasonUrl });
  } catch (error) {
    return hajjInternalError('progress link', error, language);
  }
}

export const POST = withFailedRequestLog('/api/public/hajj/[org]/[season]/progress-link', handlePost);
