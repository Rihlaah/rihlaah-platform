import { hajjCallerOf, hajjErrorResponse, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { listHajjDashboardRegistrations } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';
import { parseRegistrationStatus } from '@/lib/services/hajj-dashboard/registration-status';

import type { NextRequest } from 'next/server';

const MAX_SEARCH_LENGTH = 100;

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  try {
    const result = await listHajjDashboardRegistrations({
      ...hajjCallerOf(request),
      seasonSlug: params.get('season') || null,
      search: (params.get('q') ?? '').slice(0, MAX_SEARCH_LENGTH),
      page: Number(params.get('page') ?? '1'),
      status: parseRegistrationStatus(params.get('status')),
    });
    return hajjJson(result);
  } catch (error: unknown) {
    return hajjErrorResponse(error, await getRequestTranslator('hajj'));
  }
}
