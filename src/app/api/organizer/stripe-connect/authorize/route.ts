import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  authorizeStripeConnect,
  StripeConnectError,
} from '@/lib/services/stripe/stripe-connect-service';

import type { NextRequest } from 'next/server';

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
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return apiError(API_ERRORS.INTERNAL, 500, {
      error: error,
      context: 'stripe-connect-authorize',
    });
  }
}
