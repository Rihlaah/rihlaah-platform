import { NextResponse } from 'next/server';

import { serverMessage } from '@/lib/i18n/server/server-messages';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { groupService } from '@/lib/repositories/group-repository';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

async function handleGet(
  _request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;
    await assertTripOwnership(tripId);
    const groups = await groupService.getSummariesByTripId(tripId, true);
    return NextResponse.json({
      groups: groups.map((group) => ({ id: group.id, group_name: group.group_name })),
    });
  } catch (error) {
    noteRouteError(error);
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
    }
    return NextResponse.json({ error: await serverMessage('errors.internal') }, { status: 500 });
  }
}

export const GET = withFailedRequestLog('/api/trips/[tripId]/groups', handleGet);
