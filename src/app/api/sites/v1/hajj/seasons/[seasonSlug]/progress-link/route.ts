import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { answerProgressLink } from '@/lib/services/hajj-registration/mail-requests';
import { loadPublishedHajjSeasonOfOrganization } from '@/lib/services/hajj-registration/public-season-gate';
import { siteValidationFailedWith } from '@/lib/services/sites/site-api-errors';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import {
  SITE_BASE_URL_REFUSED,
  siteHajjMailLinks,
  siteHajjPageOfBody,
} from '@/lib/services/sites/site-hajj-page';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';

// Card #763: POST /api/sites/v1/hajj/seasons/{seasonSlug}/progress-link — the public
// route of the same name; the optional `base_url` is the season page the mailed link opens.
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/seasons/[seasonSlug]/progress-link',
  withSiteAuth<{ seasonSlug: string }>(async (req, context, { seasonSlug }) => {
    const language = siteHajjLanguage(context.errors.locale);
    const limited = await refuseWhenSiteRateLimited(
      req,
      context,
      SITE_RATE_LIMITS.hajjProgressLink,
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
      const { page, rest } = siteHajjPageOfBody({
        body: await readJsonBody(req),
        baseUrls: context.site.baseUrls,
        seasonSlug: gate.season.slug,
      });
      if (!page) {
        return siteValidationFailedWith(context.errors, SITE_BASE_URL_REFUSED);
      }
      const { seasonUrl } = siteHajjMailLinks(page, gate, '');
      return await answerProgressLink({ gate, body: rest, language, seasonUrl });
    } catch (error) {
      return hajjInternalError('site progress link', error, language);
    }
  }),
);
