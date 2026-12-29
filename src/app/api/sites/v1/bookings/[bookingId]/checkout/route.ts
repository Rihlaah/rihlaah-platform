import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { alertWhenSiteRouteFailed } from '@/lib/services/sites/site-alert';
import { siteCodeResponse, siteValidationFailedWith } from '@/lib/services/sites/site-api-errors';
import {
  isResultProofOfBooking,
  isSiteBooking,
  startSiteCheckout,
} from '@/lib/services/sites/site-checkout';
import { siteJson } from '@/lib/services/sites/site-json';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { resolveSiteReturnBase } from '@/lib/services/sites/site-return-url';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteCheckoutSchema } from '@/lib/validations/sites-v1.schema';
import { siteCheckoutResponseSchema } from '@/lib/validations/sites-v1-response.schema';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { SiteCheckoutRequest } from '@/lib/validations/sites-v1.schema';
import type { NextRequest, NextResponse } from 'next/server';
import type { ZodError } from 'zod';

const RETURN_URL_REFUSED = [
  {
    path: 'return_base_url',
    message: 'Must be an https origin of this site (base_urls) without query or fragment',
  },
];

function isResultProofIssue(error: ZodError | undefined): boolean {
  return Boolean(error?.issues.some((issue) => issue.path[0] === 'result_proof'));
}

async function checkoutForSite(
  req: NextRequest,
  context: SiteRequestContext,
  input: { bookingId: string; request: SiteCheckoutRequest },
): Promise<NextResponse> {
  try {
    const proven = isResultProofOfBooking({
      bookingId: input.bookingId,
      resultProof: input.request.result_proof,
    });
    if (!proven) {
      return siteCodeResponse('NOT_FOUND');
    }
    const owned = await isSiteBooking({
      bookingId: input.bookingId,
      organizationId: context.site.organizationId,
    });
    if (!owned) {
      return siteCodeResponse('NOT_FOUND');
    }
    const returnBaseUrl = resolveSiteReturnBase(
      input.request.return_base_url,
      context.site.baseUrls,
    );
    if (!returnBaseUrl) {
      return siteValidationFailedWith(context.errors, RETURN_URL_REFUSED);
    }
    const result = await startSiteCheckout({
      bookingId: input.bookingId,
      paymentMethod: input.request.payment_method,
      returnBaseUrl,
      appBaseUrl: process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin,
      language: context.errors.locale,
    });
    return siteJson(siteCheckoutResponseSchema, result);
  } catch (error) {
    return context.errors.mapError(error, 'sites/checkout', input.bookingId);
  }
}

// Card #756: POST /api/sites/v1/bookings/{bookingId}/checkout — opens the
// payment page of a booking of the key's organization.
export const POST = withFailedRequestLog(
  '/api/sites/v1/bookings/[bookingId]/checkout',
  withSiteAuth<{ bookingId: string }>(async (req, context, { bookingId }) => {
    const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.checkout);
    if (limited) {
      return limited;
    }
    const body = await parseSiteBody(req, siteCheckoutSchema, context.errors);
    if (!body.ok) {
      // A missing or malformed result_proof reads like a wrong one: the booking is unknown.
      return isResultProofIssue(body.error) ? siteCodeResponse('NOT_FOUND') : body.response;
    }
    return alertWhenSiteRouteFailed(
      await checkoutForSite(req, context, { bookingId, request: body.data }),
      {
        eventKey: 'api.sites.booking.checkout.unhandled',
        title: 'Unhandled error starting a checkout through the site API',
        siteId: context.site.siteId,
      },
    );
  }),
);
