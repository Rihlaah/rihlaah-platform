import { NextResponse } from 'next/server';

import { resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';
import { authenticatePaymentConnect } from '@/lib/services/organizer/payment-connect-auth';
import {
  authorizeStripeConnect,
  StripeConnectError,
} from '@/lib/services/stripe/stripe-connect-service';
import { createSupabaseServerClient } from '@/lib/supabase/server';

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

// The `code` is exchanged with Stripe's OAuth token endpoint below. The org the
// resulting Stripe account gets bound to must come from the authenticated
// caller — never from a client-supplied `state`/org id, which is forgeable and
// previously let any caller hijack another organization's payouts.
async function mapAuthorizeAuthError(error: unknown): Promise<NextResponse | null> {
  if (error instanceof OrganizerAuthError) {
    return apiError(await serverMessage('access.unauthorized'), 401);
  }
  if (error instanceof OrganizerForbiddenError) {
    return apiError(await serverMessage('access.unauthorized'), 403);
  }
  return null;
}

async function handlePost(req: NextRequest) {
  try {
    const { organizationId } = await authenticatePaymentConnect(req.headers);
    const body = await req.json();

    const result = await authorizeStripeConnect({
      code: body.code,
      organizationId,
    });

    return NextResponse.json({
      success: true,
      message: await serverMessage('messages.stripeConnected'),
      stripe_account_id: result.stripeAccountId,
    });
  } catch (error) {
    const mappedAuthError = await mapAuthorizeAuthError(error);
    if (mappedAuthError) {
      return mappedAuthError;
    }
    if (error instanceof StripeConnectError) {
      return reportIfUnhandled(
        NextResponse.json({ code: error.code, error: error.message }, { status: error.statusCode }),
      );
    }
    return reportIfUnhandled(
      apiError(await serverMessage('errors.internal'), HTTP_INTERNAL_SERVER_ERROR, {
        error: error,
        context: 'stripe-connect-authorize',
      }),
    );
  }
}

// Stripe's OAuth redirect lands here as a browser navigation (GET ?code=...).
// Every outcome is a redirect back to Mijn organisatie: a refused or made-up
// code becomes ?stripe_error=oauth_failed, never a 500 page.
const MIJN_ORGANISATIE_PATH = '/dashboard/organisator/mijn-organisatie';
const HTTP_FOUND = 302;

function redirectToDashboard(req: NextRequest, query: string): NextResponse {
  const base = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  return NextResponse.redirect(`${base}${MIJN_ORGANISATIE_PATH}?${query}`, HTTP_FOUND);
}

async function resolveCookieOrganizationId(): Promise<string | null> {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) {
    return null;
  }
  const caller = await resolveOrganizerCaller(client, user.id);
  return caller && canActAsOrganizer(caller.roles) ? caller.organizationId : null;
}

async function connectFromCallback(req: NextRequest): Promise<string> {
  const organizationId = await resolveCookieOrganizationId();
  if (!organizationId) {
    return 'stripe_error=session';
  }
  const code = req.nextUrl.searchParams.get('code') ?? '';
  await authorizeStripeConnect({ code, organizationId });
  return 'stripe_connect=success';
}

async function handleGet(req: NextRequest) {
  try {
    return redirectToDashboard(req, await connectFromCallback(req));
  } catch (error) {
    console.error('[stripe-connect/authorize] callback failed', error);
    return redirectToDashboard(req, 'stripe_error=oauth_failed');
  }
}

export const POST = withFailedRequestLog('/api/organizer/stripe-connect/authorize', handlePost);
export const GET = withFailedRequestLog('/api/organizer/stripe-connect/authorize', handleGet);
