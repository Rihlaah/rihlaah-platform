import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { answerPriceUpdates } from '@/lib/services/hajj-registration/mail-requests';
import { loadPublishedHajjSeasonOfOrganization } from '@/lib/services/hajj-registration/public-season-gate';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';

// Card #763: POST /api/sites/v1/hajj/seasons/{seasonSlug}/price-updates — the public
// route of the same name, for the organization of the site key.
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/seasons/[seasonSlug]/price-updates',
  withSiteAuth<{ seasonSlug: string }>(async (req, context, { seasonSlug }) => {
    const language = siteHajjLanguage(context.errors.locale);
    const limited = await refuseWhenSiteRateLimited(
      req,
      context,
      SITE_RATE_LIMITS.hajjPriceUpdates,
    );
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
      return await answerPriceUpdates({ gate, body: await readJsonBody(req), language });
    } catch (error) {
      return hajjInternalError('site price updates', error, language);
    }
  }),
);
