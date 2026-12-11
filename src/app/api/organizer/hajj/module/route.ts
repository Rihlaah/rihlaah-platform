import { hajjCallerOf, hajjErrorResponse, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getHajjModuleStatus } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';

import type { NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  try {
    return hajjJson(await getHajjModuleStatus(hajjCallerOf(request)));
  } catch (error: unknown) {
    return hajjErrorResponse(error);
  }
}
