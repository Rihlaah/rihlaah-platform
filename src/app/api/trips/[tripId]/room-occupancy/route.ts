import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getRoomOccupancyForTrip } from '@/lib/services/trip/trip-room-occupancy-service';

import type { NextRequest } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    const accommodations = await getRoomOccupancyForTrip(tripId);

    if (!accommodations) {
      return NextResponse.json({
        accommodations: [],
        success: true,
        message: 'No accommodations found for this trip',
      });
    }

    return NextResponse.json({ accommodations, success: true });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'room-occupancy' });
  }
}
