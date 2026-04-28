import { NextResponse } from 'next/server';

import { tripService } from '@/lib/database';
import {
  createSingleActivity,
  fetchTripActivities,
  generateBulkActivities,
} from '@/lib/services/trip/trip-schedule-service';

import type { NextRequest } from 'next/server';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    const isArchived = await tripService.isArchived(tripId);
    if (isArchived) {
      return NextResponse.json(
        { error: 'Cannot modify activities: trip is archived' },
        { status: 403 },
      );
    }

    const body = await request.json();

    if (body.datum && body.tijd && body.naam) {
      const activity = await createSingleActivity(tripId, body);
      return NextResponse.json({
        success: true,
        activity,
        message: 'Activiteit succesvol aangemaakt',
      });
    }

    const { overwrite } = body;
    const activities = await generateBulkActivities(tripId, overwrite);
    return NextResponse.json({
      success: true,
      activities,
      message: 'Systeem-activiteiten succesvol bijgewerkt',
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'ACTIVITIES_EXIST') {
      return NextResponse.json(
        { error: 'System activities already exist', hasExistingActivities: true },
        { status: 409 },
      );
    }
    if (error instanceof Error && error.message.startsWith('Trip not found')) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;
    const activities = await fetchTripActivities(tripId);
    return NextResponse.json({ activities });
  } catch (_error) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
