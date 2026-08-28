import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';
import {
  authorizeStripeConnect,
  StripeConnectError,
} from '@/lib/services/stripe/stripe-connect-service';

import type { NextRequest } from 'next/server';

// The `code` is exchanged with Stripe's OAuth token endpoint below. The org the
// resulting Stripe account gets bound to must come from the authenticated
// caller — never from a client-supplied `state`/org id, which is forgeable and
// previously let any caller hijack another organization's payouts.
function mapAuthorizeAuthError(error: unknown): NextResponse | null {
  if (error instanceof OrganizerAuthError) {
    return apiError(API_ERRORS.UNAUTHORIZED, 401);
  }
  if (error instanceof OrganizerForbiddenError) {
    return apiError(API_ERRORS.UNAUTHORIZED, 403);
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const { organizationId } = await authenticateOrganizer(req.headers.get('authorization'));
    const body = await req.json();

    const result = await authorizeStripeConnect({
      code: body.code,
      organizationId,
    });

    return NextResponse.json({
      success: true,
      message: 'Stripe account successfully connected',
      stripe_account_id: result.stripeAccountId,
    });
  } catch (error) {
    const mappedAuthError = mapAuthorizeAuthError(error);
    if (mappedAuthError) {
      return mappedAuthError;
    }
    if (error instanceof StripeConnectError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return apiError(API_ERRORS.INTERNAL, 500, {
      error: error,
      context: 'stripe-connect-authorize',
    });
  }
}
