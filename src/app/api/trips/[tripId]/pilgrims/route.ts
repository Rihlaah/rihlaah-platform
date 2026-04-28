import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { addPilgrimToTrip } from '@/lib/services/trip/trip-pilgrim-link-service';

import type { NextRequest } from 'next/server';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;
    const body = await request.json();
    const { pilgrimId } = body;

    if (!pilgrimId) {
      return NextResponse.json({ error: 'pilgrimId is required' }, { status: 400 });
    }

    const authHeader = request.headers.get('authorization');
    const result = await addPilgrimToTrip({ authHeader, tripId, pilgrimId });

    if (result.authError) {
      return NextResponse.json({ error: result.authError }, { status: result.authStatus ?? 401 });
    }

    if (result.notFoundError) {
      return NextResponse.json({ error: result.notFoundError }, { status: 404 });
    }

    if (result.dbError) {
      return NextResponse.json({ error: result.dbError }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: result.linkData });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'trips/pilgrims' });
  }
}
