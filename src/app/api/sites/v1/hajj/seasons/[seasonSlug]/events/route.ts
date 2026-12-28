import { NextResponse } from 'next/server';

import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { recordHajjAnalyticsBatch } from '@/lib/services/hajj-analytics/hajj-event-ingest';
import {
  hajjApiError,
  hajjInternalError,
  hajjInvalidBatchError,
  readJsonBody,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { loadPublishedHajjSeasonOfOrganization } from '@/lib/services/hajj-registration/public-season-gate';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { hajjAnalyticsBatchSchema } from '@/lib/validations/hajj-analytics-event.schema';

const HTTP_NO_CONTENT = 204;

// Card #756: POST /api/sites/v1/hajj/seasons/{seasonSlug}/events — the public Hajj page's
// analytics batch. Organization and season come from the key and the path, never the body.
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/seasons/[seasonSlug]/events',
  withSiteAuth<{ seasonSlug: string }>(async (req, context, { seasonSlug }) => {
    const language = siteHajjLanguage(context.errors.locale);
    const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.hajjEvents);
    if (limited) {
      return limited;
    }
    try {
      const gate = await loadPublishedHajjSeasonOfOrganization(
        context.site.organizationId,
        seasonSlug,
      );
      if (!gate) {
        return await hajjApiError('NOT_FOUND', language);
      }
      const parsed = hajjAnalyticsBatchSchema.safeParse(await readJsonBody(req));
      if (!parsed.success) {
        return await hajjInvalidBatchError(language);
      }
      const scope = { organizationId: gate.organization.id, seasonId: gate.season.id };
      const isRecorded = await recordHajjAnalyticsBatch(scope, parsed.data);
      return isRecorded
        ? new NextResponse(null, { status: HTTP_NO_CONTENT })
        : await hajjApiError('INTERNAL', language);
    } catch (error) {
      return hajjInternalError('site record analytics events', error, language);
    }
  }),
);
