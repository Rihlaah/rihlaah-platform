import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getRoomAvailabilityForAccommodation } from '@/lib/services/room-assignment/room-availability-fetch-service';

import type { NextRequest } from 'next/server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ accommodationId: string }> },
) {
  try {
    const { accommodationId } = await params;

    const rooms = await getRoomAvailabilityForAccommodation(accommodationId);

    return NextResponse.json(rooms);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'room-availability' });
  }
}
