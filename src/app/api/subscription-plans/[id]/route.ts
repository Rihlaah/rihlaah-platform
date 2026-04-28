import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  SubscriptionPlanError,
  updateSubscriptionPlan,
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

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();

    const accessToken = extractAccessToken(req.headers.get('authorization'));

    if (!accessToken) {
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const {
      data: { user },
      error: authError,
    } = await verifyUserFromToken(accessToken);

    if (authError || !user) {
      return apiError(API_ERRORS.UNAUTHORIZED, 401, {
        error: authError,
        context: 'subscription-plans/[id]',
      });
    }

    const data = await updateSubscriptionPlan({
      planId: id,
      authUserId: user.id,
      updateData: body,
    });

    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof SubscriptionPlanError) {
      const responseBody = error.payload
        ? { error: error.message, ...error.payload }
        : { error: error.message };

      return NextResponse.json(responseBody, { status: error.statusCode });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'subscription-plans/[id]' });
  }
}
