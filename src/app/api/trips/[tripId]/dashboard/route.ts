import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { getTripDashboardData } from '@/lib/services/trip/trip-dashboard-service';

import type { NextRequest } from 'next/server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    await assertTripOwnership(tripId);

    const trip = await getTripDashboardData(tripId);

    return NextResponse.json(trip);
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error,
      context: 'trip-dashboard',
    });
  }
}
