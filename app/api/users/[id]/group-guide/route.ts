import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { getGroupGuideForUser } from '@/lib/services/user/user-guide-service';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const result = await getGroupGuideForUser(id);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'group-guide' });
  }
}
