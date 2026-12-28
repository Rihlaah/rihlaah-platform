import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';
import { areRoomsOfTrip, findSiteTrip } from '@/lib/services/sites/site-booking-trip';
import { siteJson } from '@/lib/services/sites/site-json';
import { quoteSiteBooking } from '@/lib/services/sites/site-quote';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteQuoteSchema } from '@/lib/validations/sites-v1.schema';
import { siteQuoteResponseSchema } from '@/lib/validations/sites-v1-response.schema';

// Card #756: POST /api/sites/v1/trips/{tripSlug}/quote — the server price of
// a selection, through the same steps booking create runs.
export const POST = withFailedRequestLog(
  '/api/sites/v1/trips/[tripSlug]/quote',
  withSiteAuth<{ tripSlug: string }>(async (req, context, { tripSlug }) => {
    const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.quote);
    if (limited) {
      return limited;
    }
    const body = await parseSiteBody(req, siteQuoteSchema, context.errors);
    if (!body.ok) {
      return body.response;
    }
    const { organizationId } = context.site;
    const trip = await findSiteTrip({ organizationId, slug: tripSlug });
    if (!trip || !(await areRoomsOfTrip(trip.id, body.data.room_selection))) {
      return siteCodeResponse('NOT_FOUND');
    }
    try {
      const language = { locale: context.errors.locale, translate: context.errors.translate };
      const quote = await quoteSiteBooking({
        organizationId,
        tripId: trip.id,
        request: body.data,
        language,
      });
      return siteJson(siteQuoteResponseSchema, quote);
    } catch (error) {
      return context.errors.mapError(error, 'sites/quote');
    }
  }),
);
