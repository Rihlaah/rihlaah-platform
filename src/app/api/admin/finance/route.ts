import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { requireAdminAuth } from '@/lib/services/admin/admin-auth-guard';
import { fetchAdminFinanceData } from '@/lib/services/admin/admin-finance-service';

import type { NextRequest } from 'next/server';

const MIN_MONTH = 1;
const MAX_MONTH = 12;
const MIN_YEAR = 2020;
const MAX_YEAR = 2100;

function parseFinanceParams(searchParams: URLSearchParams): { month: number; year: number } | null {
  const month = parseInt(searchParams.get('month') || '', 10);
  const year = parseInt(searchParams.get('year') || '', 10);

  if (isNaN(month) || month < MIN_MONTH || month > MAX_MONTH) {
    return null;
  }
  if (isNaN(year) || year < MIN_YEAR || year > MAX_YEAR) {
    return null;
  }

  return { month, year };
}

export async function GET(req: NextRequest) {
  try {
    const params = parseFinanceParams(req.nextUrl.searchParams);
    if (!params) {
      return NextResponse.json(
        { error: 'Valid month (1-12) and year are required' },
        { status: 400 },
      );
    }

    const auth = await requireAdminAuth(req.headers.get('authorization'));
    if (!auth.authorized) {
      return auth.errorResponse;
    }

    const result = await fetchAdminFinanceData(params);

    if (result.error) {
      return apiError(API_ERRORS.INTERNAL, 500, { error: result.error, context: 'admin-finance' });
    }

    return NextResponse.json({ data: result.data });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'admin-finance' });
  }
}
