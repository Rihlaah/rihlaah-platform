import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getTripDashboardData } from '@/lib/services/trip/trip-dashboard-service';

import type { NextRequest } from 'next/server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    const trip = await getTripDashboardData(tripId);

    return NextResponse.json(trip);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'trip-dashboard' });
  }
}
