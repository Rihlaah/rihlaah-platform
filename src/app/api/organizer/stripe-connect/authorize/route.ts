import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { sendAlert } from '@/lib/monitoring/alert';
import {
  authorizeStripeConnect,
  StripeConnectError,
} from '@/lib/services/stripe/stripe-connect-service';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;

function reportIfUnhandled(response: NextResponse): NextResponse {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    void sendAlert({
      severity: 'P1',
      eventKey: 'api.organizer.stripe-connect.authorize.unhandled',
      title: 'Unhandled error authorizing a Stripe Connect account',
      context: { status: response.status },
    });
  }
  return response;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const result = await authorizeStripeConnect({
      code: body.code,
      state: body.state ?? null,
    });

    return NextResponse.json({
      success: true,
      message: 'Stripe account successfully connected',
      stripe_account_id: result.stripeAccountId,
    });
  } catch (error) {
    if (error instanceof StripeConnectError) {
      return reportIfUnhandled(
        NextResponse.json({ error: error.message }, { status: error.statusCode }),
      );
    }
    return reportIfUnhandled(
      apiError(API_ERRORS.INTERNAL, HTTP_INTERNAL_SERVER_ERROR, {
        error: error,
        context: 'stripe-connect-authorize',
      }),
    );
  }
}
