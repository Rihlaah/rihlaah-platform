import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { answerHajjPotential } from '@/lib/services/hajj-potential-capture/potential-request';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { loadPublishedHajjSeasonOfOrganization } from '@/lib/services/hajj-registration/public-season-gate';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';

// Card #860: POST /api/sites/v1/hajj/seasons/{seasonSlug}/potentials — what a visitor of the
// client site typed in the Hajj form before sending it (same body as the public route).
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/seasons/[seasonSlug]/potentials',
  withSiteAuth<{ seasonSlug: string }>(async (req, context, { seasonSlug }) => {
    const language = siteHajjLanguage(context.errors.locale);
    const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.hajjPotentials);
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
      const refuseNewEntry = () =>
        refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.hajjPotentialsNew);
      const body = await readJsonBody(req);
      return await answerHajjPotential({ gate, body, language, refuseNewEntry });
    } catch (error) {
      return hajjInternalError('site save potential', error, language);
    }
  }),
);
