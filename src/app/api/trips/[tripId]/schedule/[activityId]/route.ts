import { NextResponse } from 'next/server';

import { deleteActivity, updateActivity } from '@/lib/services/trip/trip-activity-service';

import type { NextRequest } from 'next/server';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> },
) {
  try {
    const { tripId, activityId } = await params;
    const input = await request.json();

    if (!input.tijd || !input.naam || !input.datum) {
      return NextResponse.json({ error: 'Tijd, naam en datum zijn verplicht' }, { status: 400 });
    }

    const activity = await updateActivity({ tripId, activityId, input });
    return NextResponse.json({
      success: true,
      activity,
      message: 'Activiteit succesvol bijgewerkt',
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'TRIP_ARCHIVED') {
      return NextResponse.json(
        { error: 'Cannot update activity: trip is archived' },
        { status: 403 },
      );
    }
    if (error instanceof Error && error.message === 'ACTIVITY_NOT_FOUND') {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> },
) {
  try {
    const { tripId, activityId } = await params;

    await deleteActivity({ tripId, activityId });
    return NextResponse.json({ success: true, message: 'Activiteit succesvol verwijderd' });
  } catch (error) {
    if (error instanceof Error && error.message === 'TRIP_ARCHIVED') {
      return NextResponse.json(
        { error: 'Cannot delete activity: trip is archived' },
        { status: 403 },
      );
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
