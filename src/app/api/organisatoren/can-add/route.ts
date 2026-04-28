import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  checkCanAddOrganisator,
  ForbiddenError,
  LimitReachedError,
  NoSubscriptionError,
  UnauthorizedError,
} from '@/lib/services/organisation/organisator-manage-service';

import type { NextRequest } from 'next/server';

function extractAccessToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.substring(7);
}

export async function GET(request: NextRequest) {
  try {
    const accessToken = extractAccessToken(request);
    if (!accessToken) {
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const organisatieId = searchParams.get('organisatie_id');

    const result = await checkCanAddOrganisator({
      accessToken,
      requestedOrganisatieId: organisatieId,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof NoSubscriptionError) {
      return NextResponse.json({ canAdd: false, reason: error.reason });
    }
    if (error instanceof LimitReachedError) {
      return NextResponse.json({
        canAdd: false,
        reason: error.reason,
        currentCount: error.currentCount,
        maxOrganisatoren: error.maxOrganisatoren,
      });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'organisatoren-can-add' });
  }
}
