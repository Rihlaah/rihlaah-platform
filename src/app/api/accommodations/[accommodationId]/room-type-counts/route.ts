import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getRoomTypeCountsForAccommodation } from '@/lib/services/room-assignment/room-type-counts-fetch-service';

import type { NextRequest } from 'next/server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ accommodationId: string }> },
) {
  try {
    const { accommodationId } = await params;

    const counts = await getRoomTypeCountsForAccommodation(accommodationId);

    return NextResponse.json(counts);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'room-type-counts' });
  }
}
