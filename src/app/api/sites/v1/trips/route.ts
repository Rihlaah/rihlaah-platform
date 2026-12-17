import { siteJson } from '@/lib/services/sites/site-json';
import { listOpenTrips } from '@/lib/services/sites/site-trip-catalog';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteTripListResponseSchema } from '@/lib/validations/sites-v1-response.schema';

// Card #756: GET /api/sites/v1/trips — the open trips of the key's organization.
export const GET = withSiteAuth(async (_req, { site }) =>
  siteJson(siteTripListResponseSchema, { trips: await listOpenTrips(site.organizationId) }),
);
