import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { requireAdminAuth } from '@/lib/services/admin/admin-auth-guard';
import { fetchAdminMetrics } from '@/lib/services/admin/admin-metrics-service';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminAuth(req.headers.get('authorization'));
    if (!auth.authorized) {
      return auth.errorResponse;
    }

    const result = await fetchAdminMetrics();

    if (result.error) {
      return apiError(API_ERRORS.INTERNAL, 500, { error: result.error, context: 'admin-metrics' });
    }

    return NextResponse.json(result.data);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'admin-metrics' });
  }
}
