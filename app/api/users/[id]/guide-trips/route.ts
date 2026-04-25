import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getGuideTripsForUser } from '@/lib/services/user/user-guide-service';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const trips = await getGuideTripsForUser(id);

    return NextResponse.json({ trips }, { status: 200 });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'guide-trips' });
  }
}
