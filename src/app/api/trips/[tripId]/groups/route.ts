import { NextResponse } from 'next/server';

import { serverMessage } from '@/lib/i18n/server/server-messages';
import { groupService } from '@/lib/repositories/group-repository';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

export async function GET(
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
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: await serverMessage('errors.notFound') }, { status: 404 });
    }
    return NextResponse.json({ error: await serverMessage('errors.internal') }, { status: 500 });
  }
}
