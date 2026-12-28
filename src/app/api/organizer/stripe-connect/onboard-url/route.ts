import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  generateOnboardUrl,
  StripeConnectError,
} from '@/lib/services/stripe/stripe-connect-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;

function reportIfUnhandled(response: NextResponse): NextResponse {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    void sendAlert({
      severity: 'P1',
      eventKey: 'api.organizer.stripe-connect.onboard-url.unhandled',
      title: 'Unhandled error generating a Stripe Connect onboarding link',
      context: { status: response.status },
    });
  }
  return response;
}

function extractAccessToken(authHeader: string | null): string | null {
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.substring(7);
}

async function verifyUserFromToken(accessToken: string) {
  const supabase = getSupabaseAdmin();
  return supabase.auth.getUser(accessToken);
}

async function handleGet(req: NextRequest) {
  try {
    const accessToken = extractAccessToken(req.headers.get('authorization'));

    if (!accessToken) {
      return NextResponse.json({ error: await serverMessage('access.noToken') }, { status: 401 });
    }

    const {
      data: { user },
      error: authError,
    } = await verifyUserFromToken(accessToken);

    if (authError || !user) {
      return apiError(await serverMessage('access.unauthorized'), 401, {
        error: authError,
        context: 'stripe-connect-onboard-url',
      });
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

    const result = await generateOnboardUrl({
      userContext: { authUserId: user.id, email: user.email },
      requestedOrganizationId: req.headers.get('x-organization-id'),
      baseUrl,
    });

    return NextResponse.json({
      url: result.url,
      expires_at: result.expiresAt,
    });
  } catch (error) {
    if (error instanceof StripeConnectError) {
      return reportIfUnhandled(
        NextResponse.json({ error: error.message }, { status: error.statusCode }),
      );
    }
    return reportIfUnhandled(
      apiError(await serverMessage('errors.internal'), HTTP_INTERNAL_SERVER_ERROR, {
        error: error,
        context: 'stripe-connect-onboard-url',
      }),
    );
  }
}

export const GET = withFailedRequestLog('/api/organizer/stripe-connect/onboard-url', handleGet);
