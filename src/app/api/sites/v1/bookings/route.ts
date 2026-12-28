import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { alertWhenSiteRouteFailed } from '@/lib/services/sites/site-alert';
import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';
import { createSiteBooking } from '@/lib/services/sites/site-booking-create';
import { areRoomsOfTrip, findSiteTrip } from '@/lib/services/sites/site-booking-trip';
import { siteJson } from '@/lib/services/sites/site-json';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { isUuid } from '@/lib/utils/uuid';
import { siteBookingSchema } from '@/lib/validations/sites-v1.schema';
import { siteBookingResponseSchema } from '@/lib/validations/sites-v1-response.schema';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { SiteBookingRequest } from '@/lib/validations/sites-v1.schema';
import type { NextRequest, NextResponse } from 'next/server';

const HTTP_CREATED = 201;

// UC-CHAOS-003 for sites: a retry after a lost answer resends the same
// Idempotency-Key and gets the same booking. Anything not a UUID is ignored.
function idempotencyKeyOf(req: NextRequest): string | null {
  const key = req.headers.get('idempotency-key');
  return isUuid(key) ? key : null;
}

async function bookForSite(
  req: NextRequest,
  context: SiteRequestContext,
  request: SiteBookingRequest,
): Promise<NextResponse> {
  const { organizationId } = context.site;
  try {
    const trip = await findSiteTrip({ organizationId, slug: request.trip_slug });
    if (!trip || !(await areRoomsOfTrip(trip.id, request.room_selection))) {
      return siteCodeResponse('NOT_FOUND');
    }
    const idempotencyKey = idempotencyKeyOf(req);
    const created = await createSiteBooking({
      organizationId,
      tripId: trip.id,
      request,
      idempotencyKey,
    });
    return siteJson(siteBookingResponseSchema, created, HTTP_CREATED);
  } catch (error) {
    return context.errors.mapError(error, 'sites/bookings');
  }
}

// Card #756: POST /api/sites/v1/bookings — books a trip of the key's
// organization through the public booking create service.
export const POST = withFailedRequestLog(
  '/api/sites/v1/bookings',
  withSiteAuth(async (req, context) => {
    const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.bookingCreate);
    if (limited) {
      return limited;
    }
    const body = await parseSiteBody(req, siteBookingSchema, context.errors);
    if (!body.ok) {
      return body.response;
    }
    return alertWhenSiteRouteFailed(await bookForSite(req, context, body.data), {
      eventKey: 'api.sites.booking.create.unhandled',
      title: 'Unhandled error creating a booking through the site API',
      siteId: context.site.siteId,
    });
  }),
);
