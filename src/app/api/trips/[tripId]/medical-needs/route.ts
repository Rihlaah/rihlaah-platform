import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getMedicalNeedsForTrip } from '@/lib/services/trip/trip-medical-needs-service';

import type { NextRequest } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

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
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'medical-needs' });
  }
}
