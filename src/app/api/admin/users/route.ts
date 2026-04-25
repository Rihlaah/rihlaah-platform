import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { requireAdminAuth } from '@/lib/services/admin/admin-auth-guard';
import { fetchAdminUsersList } from '@/lib/services/admin/admin-users-service';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminAuth(req.headers.get('authorization'));
    if (!auth.authorized) {
      return auth.errorResponse;
    }

    const result = await fetchAdminUsersList();

    if (result.error) {
      return apiError(API_ERRORS.INTERNAL, 500, { error: result.error, context: 'admin-users' });
    }

    return NextResponse.json(result.data);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'admin-users' });
  }
}
