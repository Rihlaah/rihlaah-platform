import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { siteValidationFailed } from '@/lib/services/sites/site-api-errors';
import { siteJson } from '@/lib/services/sites/site-json';
import { listOpenTrips } from '@/lib/services/sites/site-trip-catalog';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteTripListQuerySchema } from '@/lib/validations/sites-v1.schema';
import { siteTripListResponseSchema } from '@/lib/validations/sites-v1-response.schema';

// Card #756: GET /api/sites/v1/trips — the open trips of the key's organization.
// Optional ?include_past=true and ?include_closed=true widen the list (default: off).
export const GET = withFailedRequestLog(
  '/api/sites/v1/trips',
  withSiteAuth(async (req, { site, errors }) => {
    const query = siteTripListQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
    if (!query.success) {
      return siteValidationFailed(errors, query.error);
    }
    const scope = {
      includePast: query.data.include_past,
      includeClosed: query.data.include_closed,
    };
    return siteJson(siteTripListResponseSchema, {
      trips: await listOpenTrips(site.organizationId, scope),
    });
  }),
);
