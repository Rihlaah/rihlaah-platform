import { NextResponse } from 'next/server';

import { FlightLookupError, lookupFlight } from '@/lib/services/flight/flight-lookup-service';

import type { NextRequest } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ flightNumber: string }> },
) {
  try {
    const { searchParams } = new URL(request.url);
    const direction = searchParams.get('direction') || 'heen';
    const rawDate = searchParams.get('date');
    const resolvedParams = await params;

    const flightData = await lookupFlight({
      rawFlightNumber: resolvedParams.flightNumber,
      rawDate,
      direction,
    });

    return NextResponse.json(flightData);
  } catch (error) {
    if (error instanceof FlightLookupError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
