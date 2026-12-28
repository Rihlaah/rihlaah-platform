import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  getSubscriptionLimits,
  SubscriptionPlanError,
} from '@/lib/services/subscription/subscription-plan-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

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

async function handleGet(request: NextRequest) {
  try {
    const accessToken = extractAccessToken(request.headers.get('authorization'));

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
        context: 'subscription-plans/limits',
      });
    }

    const { searchParams } = new URL(request.url);

    const limits = await getSubscriptionLimits({
      authUserId: user.id,
      requestedOrganizationId: searchParams.get('organization_id'),
    });

    return NextResponse.json({ limits });
  } catch (error) {
    if (error instanceof SubscriptionPlanError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'subscription-plans/limits',
    });
  }
}

export const GET = withFailedRequestLog('/api/subscription-plans/limits', handleGet);
