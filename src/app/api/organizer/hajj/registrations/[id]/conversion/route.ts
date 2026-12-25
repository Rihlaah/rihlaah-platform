import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { previewHajjConversion } from '@/lib/services/hajj-conversion/preview-service';
import { hajjActionErrorResponse } from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Card #772: what converting this registration would do. */
export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    return hajjJson(await previewHajjConversion({ ...hajjCallerOf(request), registrationId: id }));
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}
