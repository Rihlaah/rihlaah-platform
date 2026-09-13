import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getRoomAvailabilityForAccommodation } from '@/lib/services/room-assignment/room-availability-fetch-service';
import { assertAccommodationOwnership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ accommodationId: string }> },
) {
  try {
    const { accommodationId } = await params;
    await assertAccommodationOwnership(accommodationId);

    const rooms = await getRoomAvailabilityForAccommodation(accommodationId);

    return NextResponse.json(rooms);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'room-availability' });
  }
}
