import { NextResponse } from 'next/server';

import { z } from 'zod';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { parseAccessDays } from '@/lib/helpers/app-access-setting';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { previewTripAppAccess } from '@/lib/repositories/app-access-repository';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_SERVER_ERROR = 500;

const querySchema = z.object({
  mode: z.enum(['after_deposit', 'days_before', 'off']),
  days: z.string().transform(parseAccessDays).pipe(z.number()),
});

/** Card #825: what a change of the app access of a trip would do. Changes nothing. */
async function handleGet(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;
    await assertTripOwnership(tripId);
    const query = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!query.success) {
      return NextResponse.json({ error: 'Invalid setting' }, { status: HTTP_BAD_REQUEST });
    }
    const { mode, days } = query.data;
    return NextResponse.json(await previewTripAppAccess(tripId, { mode, daysBefore: days }));
  } catch (error: unknown) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json(
        { error: await serverMessage('errors.notFound') },
        { status: HTTP_NOT_FOUND },
      );
    }
    return apiError(API_ERRORS.INTERNAL, HTTP_INTERNAL_SERVER_ERROR, {
      error,
      context: 'app-access-preview',
    });
  }
}

export const GET = withFailedRequestLog('/api/trips/[tripId]/app-access-preview', handleGet);
