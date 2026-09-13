import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { getMedicalNeedsForTrip } from '@/lib/services/trip/trip-medical-needs-service';

import type { NextRequest } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    await assertTripOwnership(tripId);

    const result = await getMedicalNeedsForTrip(tripId);

    if (!result) {
      return NextResponse.json({
        medicalConditions: [],
        mobilityNeeds: { wheelchair: 0 },
        totalPilgrims: 0,
        success: true,
        message: 'No pilgrims found for this trip',
      });
    }

    return NextResponse.json({ ...result, success: true });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'medical-needs' });
  }
}
