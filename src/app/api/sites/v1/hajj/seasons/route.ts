import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { hajjApiError } from '@/lib/services/hajj-registration/hajj-api-responses';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { listSiteHajjSeasons } from '@/lib/services/sites/site-hajj-seasons';
import { siteJson } from '@/lib/services/sites/site-json';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteHajjSeasonListResponseSchema } from '@/lib/validations/sites-v1-hajj-response.schema';

// Card #756: GET /api/sites/v1/hajj/seasons — the published Hajj seasons of the key's
// organization; 404 NOT_FOUND when the organization has no Hajj module.
export const GET = withFailedRequestLog(
  '/api/sites/v1/hajj/seasons',
  withSiteAuth(async (_req, { site, errors }) => {
    const seasons = await listSiteHajjSeasons({
      organizationId: site.organizationId,
      locale: errors.locale,
    });
    return seasons
      ? siteJson(siteHajjSeasonListResponseSchema, { seasons })
      : hajjApiError('NOT_FOUND', siteHajjLanguage(errors.locale));
  }),
);
