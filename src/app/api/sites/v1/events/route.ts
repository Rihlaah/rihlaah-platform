import { NextResponse } from 'next/server';

import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';
import { recordSiteEvents } from '@/lib/services/sites/site-events';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteEventsSchema } from '@/lib/validations/sites-v1.schema';

const HTTP_NO_CONTENT = 204;

// Card #756: POST /api/sites/v1/events — booking funnel events of a trip of
// the key's organization (1 to 20 per call).
export const POST = withFailedRequestLog(
  '/api/sites/v1/events',
  withSiteAuth(async (req, context) => {
    const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.events);
    if (limited) {
      return limited;
    }
    const body = await parseSiteBody(req, siteEventsSchema, context.errors);
    if (!body.ok) {
      return body.response;
    }
    const outcome = await recordSiteEvents({
      organizationId: context.site.organizationId,
      request: body.data,
    });
    return outcome === 'recorded'
      ? new NextResponse(null, { status: HTTP_NO_CONTENT })
      : siteCodeResponse('NOT_FOUND');
  }),
);
