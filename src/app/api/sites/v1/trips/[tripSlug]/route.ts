import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';
import { siteJson } from '@/lib/services/sites/site-json';
import { loadOpenTripDetail } from '@/lib/services/sites/site-trip-detail';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteTripSlugSchema } from '@/lib/validations/sites-v1.schema';
import { siteTripDetailResponseSchema } from '@/lib/validations/sites-v1-response.schema';

// Card #756: GET /api/sites/v1/trips/{tripSlug} — one open trip of the key's
// organization, matched by its exact slug. Anything else is 404.
export const GET = withFailedRequestLog(
  '/api/sites/v1/trips/[tripSlug]',
  withSiteAuth<{ tripSlug: string }>(async (_req, { site }, { tripSlug }) => {
    const slug = siteTripSlugSchema.safeParse(tripSlug);
    const detail = slug.success
      ? await loadOpenTripDetail({ organizationId: site.organizationId, slug: slug.data })
      : null;
    return detail ? siteJson(siteTripDetailResponseSchema, detail) : siteCodeResponse('NOT_FOUND');
  }),
);
