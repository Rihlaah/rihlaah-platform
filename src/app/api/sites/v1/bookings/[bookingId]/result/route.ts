import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { siteCodeResponse, siteValidationFailed } from '@/lib/services/sites/site-api-errors';
import { loadSiteBookingResult } from '@/lib/services/sites/site-booking-result';
import { siteJson } from '@/lib/services/sites/site-json';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteResultQuerySchema } from '@/lib/validations/sites-v1.schema';
import { siteResultResponseSchema } from '@/lib/validations/sites-v1-response.schema';

// Card #756: GET /api/sites/v1/bookings/{bookingId}/result?proof=… (or
// session_id / token / payment_id) — the outcome of a booking of the key's
// organization. Without a valid proof it reads as unknown (404).
export const GET = withFailedRequestLog(
  '/api/sites/v1/bookings/[bookingId]/result',
  withSiteAuth<{ bookingId: string }>(async (req, context, { bookingId }) => {
    // Security review L4: a proof cannot be guessed at speed.
    const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.result);
    if (limited) {
      return limited;
    }
    const query = siteResultQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
    if (!query.success) {
      return siteValidationFailed(context.errors, query.error);
    }
    const result = await loadSiteBookingResult({
      bookingId,
      organizationId: context.site.organizationId,
      query: query.data,
    });
    return result ? siteJson(siteResultResponseSchema, result) : siteCodeResponse('NOT_FOUND');
  }),
);
