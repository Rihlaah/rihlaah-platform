import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { hajjApiError } from '@/lib/services/hajj-registration/hajj-api-responses';
import {
  siteValidationFailed,
  siteValidationFailedWith,
} from '@/lib/services/sites/site-api-errors';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { resolveSiteHajjPage } from '@/lib/services/sites/site-hajj-page';
import { loadSiteHajjSeasonView } from '@/lib/services/sites/site-hajj-season-view';
import { siteJson } from '@/lib/services/sites/site-json';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteHajjSeasonQuerySchema } from '@/lib/validations/sites-v1-hajj.schema';
import { siteHajjSeasonResponseSchema } from '@/lib/validations/sites-v1-hajj-response.schema';

const BASE_URL_REFUSED = [
  {
    path: 'base_url',
    message: 'Must be an https URL of this site (base_urls) without query or fragment',
  },
];

// Card #756: GET /api/sites/v1/hajj/seasons/{seasonSlug}?base_url=… — the public view of a
// published season of the key's organization (exact slug). Draft, archived, unknown → 404.
export const GET = withFailedRequestLog(
  '/api/sites/v1/hajj/seasons/[seasonSlug]',
  withSiteAuth<{ seasonSlug: string }>(async (req, { site, errors }, { seasonSlug }) => {
    const query = siteHajjSeasonQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
    if (!query.success) {
      return siteValidationFailed(errors, query.error);
    }
    const page = resolveSiteHajjPage({
      rawBaseUrl: query.data.base_url,
      baseUrls: site.baseUrls,
      seasonSlug,
    });
    if (!page) {
      return siteValidationFailedWith(errors, BASE_URL_REFUSED);
    }
    const view = await loadSiteHajjSeasonView({
      organizationId: site.organizationId,
      seasonSlug,
      locale: errors.locale,
      page,
    });
    return view
      ? siteJson(siteHajjSeasonResponseSchema, view)
      : hajjApiError('NOT_FOUND', siteHajjLanguage(errors.locale));
  }),
);
