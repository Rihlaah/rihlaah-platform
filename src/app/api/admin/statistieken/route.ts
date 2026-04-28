import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { requireAdminAuth } from '@/lib/services/admin/admin-auth-guard';
import { fetchAdminStatistics } from '@/lib/services/admin/admin-statistieken-service';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const startDate = req.nextUrl.searchParams.get('start_date');
    const endDate = req.nextUrl.searchParams.get('end_date');

    if (!startDate || !endDate) {
      return NextResponse.json({ error: 'start_date and end_date are required' }, { status: 400 });
    }

    const auth = await requireAdminAuth(req.headers.get('authorization'));
    if (!auth.authorized) {
      return auth.errorResponse;
    }

    const result = await fetchAdminStatistics({ startDate, endDate });

    if (result.error) {
      return apiError(API_ERRORS.INTERNAL, 500, {
        error: result.error,
        context: 'admin-statistieken',
      });
    }

    return NextResponse.json(result.data);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'admin-statistieken' });
  }
}
